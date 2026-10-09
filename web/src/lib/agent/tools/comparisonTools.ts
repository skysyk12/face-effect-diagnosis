import { z } from "zod";
import { getPhotoById } from "@/lib/db";
import { runPhotoComparison } from "@/lib/compare";
import { defineTool } from "./registry";

/** Phase 10：双图 AI 对比工具。 */

export const comparePhotosTool = defineTool({
  name: "compare_photos",
  description:
    "用视觉模型对比两张照片（之前/之后），输出泛红/痘痘变化、具体观察与整体结论，结果会缓存复用。用户问皮肤有没有好转、前后对比、产品有没有效果时，先 list_photos 找到同一侧脸、不同日期的两张照片再调用本工具。",
  inputSchema: z.object({
    before_photo_id: z.number().int().positive().describe("较早照片 id（来自 list_photos）"),
    after_photo_id: z.number().int().positive().describe("较晚照片 id"),
    refresh: z.boolean().optional().describe("忽略缓存重新对比，默认 false"),
  }),
  execute: async (input, ctx) => {
    const run = await runPhotoComparison({
      userId: ctx.userId,
      beforePhotoId: input.before_photo_id,
      afterPhotoId: input.after_photo_id,
      provider: ctx.provider,
      model: ctx.model,
      refresh: input.refresh,
    });

    if (!run.ok) {
      return {
        result: run.visionUnsupported ? { ok: false, message: run.error } : { ok: false, error: run.error },
        display: run.visionUnsupported ? "当前模型无法对比照片" : "照片对比失败",
      };
    }

    const { comparison, cached } = run;
    const before = getPhotoById(comparison.before_photo_id);
    const after = getPhotoById(comparison.after_photo_id);
    const r = comparison.result;

    return {
      result: {
        ok: true,
        comparison_id: comparison.id,
        cached,
        comparable: r.comparable,
        overall: r.overall,
        narrative: r.narrative,
        findings: r.findings,
        caveats: r.caveats,
        metrics: r.metrics,
        before: { photo_id: comparison.before_photo_id, date: before?.log_date ?? null },
        after: { photo_id: comparison.after_photo_id, date: after?.log_date ?? null },
      },
      display: cached
        ? `已读取对比缓存 #${comparison.id}`
        : `已完成照片对比 #${comparison.id}（${r.overall}）`,
      writtenLog: {
        type: "comparison" as const,
        comparisonId: comparison.id,
        overall: r.overall,
      },
    };
  },
});
