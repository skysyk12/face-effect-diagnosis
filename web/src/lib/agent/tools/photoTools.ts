import { z } from "zod";
import fs from "fs";
import path from "path";
import { getPhotoById, listPhotos, updatePhotoAnalysis, updatePhotoDate } from "@/lib/db";
import { LUMINA_ROOT, resolveImagePath } from "@/lib/paths";
import { toDateStr } from "@/lib/dates";
import { extractSkinMetrics, modelSupportsVision } from "@/lib/ai/text";
import { dateSchema, defineTool } from "./registry";

/** Photo listing / analysis tools. */

export const listPhotosTool = defineTool({
  name: "list_photos",
  description:
    "查询照片档案列表（id、拍摄日期、左右脸、是否已分析、缩略 URL）。date_unverified=true 表示该照片 EXIF 缺失、日期是上传当天兜底，可能不准，应主动问用户实际拍摄日期并用 set_photo_date 更正。",
  inputSchema: z.object({
    date: dateSchema.optional().describe("指定日期"),
    from: dateSchema.optional().describe("起始日期（含）"),
    to: dateSchema.optional().describe("结束日期（含）"),
    side: z.enum(["left", "right", "unknown"]).optional().describe("左脸/右脸"),
    limit: z.number().int().positive().max(200).optional().describe("最多返回数量，默认 20"),
  }),
  execute: async (input, ctx) => {
    const photos = listPhotos({
      user_id: ctx.userId,
      date: input.date,
      from: input.from,
      to: input.to,
      side: input.side,
      limit: input.limit ?? 20,
    });
    return {
      result: {
        count: photos.length,
        photos: photos.map((p) => ({
          id: p.id,
          date: p.log_date,
          side: p.side,
          analyzed: p.analysis !== null,
          analysis: p.analysis,
          date_unverified: p.date_source === "fallback",
          url: `/api/images?id=${p.id}`,
        })),
      },
      display: `已查询照片档案（${photos.length} 张）`,
    };
  },
});

export const analyzePhotoTool = defineTool({
  name: "analyze_photo",
  description:
    "用视觉模型分析一张已上传的照片，得到泛红分数、痘痘数量和文字总结，并保存到照片档案。用户上传照片后请求分析时调用。",
  inputSchema: z.object({
    photo_id: z.number().int().positive().describe("照片 id（来自 list_photos 或上传结果）"),
  }),
  execute: async (input, ctx) => {
    const photo = getPhotoById(input.photo_id);
    if (!photo) {
      return {
        result: { ok: false, error: `照片 #${input.photo_id} 不存在` },
        display: `照片 #${input.photo_id} 不存在`,
      };
    }

    if (!modelSupportsVision(ctx.provider, ctx.model)) {
      return {
        result: {
          ok: false,
          message: `当前模型 ${ctx.model} 是纯文本模型，无法查看图片。请如实告诉用户无法分析照片，并建议切换到多模态模型（如 deepseek-flash、qwen-vl-max-latest）。`,
        },
        display: `当前模型无法分析照片 #${photo.id}`,
      };
    }

    const absPath = resolveImagePath(photo.file_path);
    if (!absPath) {
      return {
        result: { ok: false, error: `照片文件不存在: ${photo.file_path}` },
        display: `照片 #${photo.id} 文件缺失`,
      };
    }

    const metrics = await extractSkinMetrics(absPath, ctx.provider, ctx.model, 25_000);
    if (!metrics) {
      return {
        result: { ok: false, error: "视觉分析失败，可稍后重试" },
        display: `照片 #${photo.id} 分析失败`,
      };
    }

    const analysis = {
      redness: typeof metrics.redness === "number" ? metrics.redness : 5,
      acne_count: typeof metrics.acne_count === "number" ? metrics.acne_count : 0,
      summary: typeof metrics.summary === "string" ? metrics.summary : "",
      analyzed_by: ctx.model,
      analyzed_at: new Date().toISOString(),
    };
    updatePhotoAnalysis(photo.id, analysis);

    return {
      result: { ok: true, photo_id: photo.id, date: photo.log_date, side: photo.side, analysis },
      display: `已分析照片 #${photo.id}（${photo.log_date}）`,
      writtenLog: {
        type: "photo_analysis" as const,
        photoId: photo.id,
        redness: analysis.redness,
        acneCount: analysis.acne_count,
        summary: analysis.summary,
      },
    };
  },
});

/**
 * Build the canonical `<date>_<side>_<name>` file name for a photo whose
 * date was corrected, keeping the original name part. Renames on disk and
 * returns the new project-relative path, or null when nothing can move.
 */
function renamePhotoFile(photo: { file_path: string; log_date: string; side: string }, newDate: string): string | null {
  const abs = resolveImagePath(photo.file_path);
  if (!abs) return null;
  const base = path.basename(abs);
  const prefix = `${photo.log_date}_${photo.side}_`;
  const namePart = base.startsWith(prefix) ? base.slice(prefix.length) : base;
  const ext = path.extname(namePart);
  const stem = namePart.slice(0, namePart.length - ext.length);
  const dir = path.dirname(abs);

  let candidate = path.join(dir, `${newDate}_${photo.side}_${stem}${ext}`);
  let n = 2;
  while (candidate !== abs && fs.existsSync(candidate)) {
    candidate = path.join(dir, `${newDate}_${photo.side}_${stem}_${n}${ext}`);
    n += 1;
  }
  if (candidate === abs) return null; // 日期没变，无需改名
  try {
    fs.renameSync(abs, candidate);
    return path.relative(LUMINA_ROOT, candidate).split(path.sep).join("/");
  } catch {
    return null;
  }
}

export const setPhotoDateTool = defineTool({
  name: "set_photo_date",
  description:
    "用户口头确认照片的实际拍摄日期后调用，更正照片日期（EXIF 缺失时日期曾是上传当天兜底）。同时会把文件重命名为规范格式。",
  inputSchema: z.object({
    photo_id: z.number().int().positive().describe("照片 id（来自 list_photos）"),
    date: dateSchema.describe("用户确认的实际拍摄日期"),
  }),
  execute: async (input) => {
    const photo = getPhotoById(input.photo_id);
    if (!photo) {
      return {
        result: { ok: false, error: `照片 #${input.photo_id} 不存在` },
        display: `照片 #${input.photo_id} 不存在`,
      };
    }
    if (input.date === photo.log_date) {
      updatePhotoDate(photo.id, input.date); // 仅标记为用户已确认
      return {
        result: { ok: true, photo_id: photo.id, date: input.date, changed: false },
        display: `照片 #${photo.id} 日期确认无误（${input.date}）`,
      };
    }

    const newRel = renamePhotoFile(photo, input.date);
    updatePhotoDate(photo.id, input.date, newRel ?? undefined);

    return {
      result: {
        ok: true,
        photo_id: photo.id,
        date: input.date,
        previous_date: photo.log_date,
        renamed: newRel !== null,
        changed: true,
      },
      display: `已更正照片 #${photo.id} 日期：${photo.log_date} → ${input.date}`,
    };
  },
});
