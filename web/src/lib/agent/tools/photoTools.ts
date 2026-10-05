import { z } from "zod";
import { getPhotoById, listPhotos, updatePhotoAnalysis } from "@/lib/db";
import { resolveImagePath } from "@/lib/paths";
import { toDateStr } from "@/lib/dates";
import { extractSkinMetrics, modelSupportsVision } from "@/lib/ai/text";
import { dateSchema, defineTool } from "./registry";

/** Photo listing / analysis tools. */

export const listPhotosTool = defineTool({
  name: "list_photos",
  description:
    "查询照片档案列表（id、拍摄日期、左右脸、是否已分析、缩略 URL）。用于回顾某段时间的照片。",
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
