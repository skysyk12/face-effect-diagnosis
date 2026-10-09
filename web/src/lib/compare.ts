import { getPhotoById } from "@/lib/db";
import { resolveImagePath } from "@/lib/paths";
import { modelSupportsVision } from "@/lib/ai/text";
import { comparePhotosViaModel } from "@/lib/ai/vision";
import {
  getComparison,
  upsertComparison,
  type PhotoComparisonRow,
} from "@/lib/db/comparisons";

/**
 * 双图对比的共享入口：agent 工具 compare_photos 与路由 /api/photos/compare
 * 都走这里（校验 → 缓存 → vision 调用 → upsert）。
 */

export type ComparisonRun =
  | { ok: true; comparison: PhotoComparisonRow; cached: boolean }
  | { ok: false; error: string; visionUnsupported?: boolean };

export async function runPhotoComparison(params: {
  userId: number;
  beforePhotoId: number;
  afterPhotoId: number;
  provider: string;
  model: string;
  refresh?: boolean;
}): Promise<ComparisonRun> {
  const { userId, beforePhotoId, afterPhotoId, provider, model, refresh } = params;

  if (beforePhotoId === afterPhotoId) {
    return { ok: false, error: "两张照片相同，无法对比" };
  }
  const before = getPhotoById(beforePhotoId);
  const after = getPhotoById(afterPhotoId);
  if (!before) return { ok: false, error: `照片 #${beforePhotoId} 不存在` };
  if (!after) return { ok: false, error: `照片 #${afterPhotoId} 不存在` };

  if (!modelSupportsVision(provider, model)) {
    return {
      ok: false,
      visionUnsupported: true,
      error: `当前模型 ${model} 是纯文本模型，无法查看图片。请如实告诉用户无法对比照片，并建议切换到多模态模型（如 deepseek-flash、qwen-vl-max-latest）。`,
    };
  }

  if (!refresh) {
    const cached = getComparison(userId, beforePhotoId, afterPhotoId);
    if (cached) return { ok: true, comparison: cached, cached: true };
  }

  const beforePath = resolveImagePath(before.file_path);
  const afterPath = resolveImagePath(after.file_path);
  if (!beforePath) return { ok: false, error: `照片 #${before.id} 文件缺失` };
  if (!afterPath) return { ok: false, error: `照片 #${after.id} 文件缺失` };

  // libvips 无法解码 HEIC（仅存量 legacy 文件；新上传前端已转 JPEG），提前给出明确原因
  for (const [photo, abs] of [
    [before, beforePath],
    [after, afterPath],
  ] as const) {
    if (/\.hei[cf]$/i.test(abs)) {
      return {
        ok: false,
        error: `照片 #${photo.id} 是 HEIC 格式，当前环境无法解码分析。请如实告诉用户这张照片看不了，换一张 JPEG 照片对比。`,
      };
    }
  }

  const result = await comparePhotosViaModel(beforePath, afterPath, provider, model);
  if (!result) {
    return { ok: false, error: "视觉对比失败，可稍后重试" };
  }

  const comparison = upsertComparison({
    user_id: userId,
    before_photo_id: before.id,
    after_photo_id: after.id,
    result,
    model,
  });
  return { ok: true, comparison, cached: false };
}
