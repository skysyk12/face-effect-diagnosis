import { z } from "zod";
import { addMemory, searchMemories, type MemoryKind } from "@/lib/db/memories";
import { defineTool } from "./registry";

/** Long-term memory tools (Phase 9). 档案=画像（update_profile），记忆=经历（本工具）。 */

const kindSchema = z
  .enum(["fact", "preference", "episode", "insight", "plan"])
  .describe("fact=事实 / preference=偏好 / episode=经历事件 / insight=感悟洞察 / plan=计划安排");

export const saveMemoryTool = defineTool({
  name: "save_memory",
  description:
    "保存一条长期记忆（跨会话）。用户分享具体经历、计划安排、偏好、感悟时调用（如“下个月要去海边出差”“上次用某产品刺痛”）。稳定不变的画像属性（肤质、过敏源、长期目标）请用 update_profile 而不是本工具。",
  inputSchema: z.object({
    content: z.string().min(4).describe("记忆内容，第三人称自包含并带时间语境，如“用户计划2026年11月去海边出差”"),
    kind: kindSchema,
    tags: z.array(z.string()).max(8).optional().describe("检索标签，如 [出差, 海边, 防晒]"),
    importance: z.number().int().min(1).max(5).optional().describe("重要度 1-5，默认 3"),
  }),
  execute: async (input, ctx) => {
    const { memory, merged } = await Promise.resolve(
      addMemory({
        user_id: ctx.userId,
        kind: input.kind as MemoryKind,
        content: input.content,
        tags: input.tags,
        source: "agent",
        importance: input.importance,
      }),
    );
    return {
      result: { ok: true, id: memory.id, merged, kind: memory.kind, content: memory.content },
      display: merged ? `已强化已有记忆 #${memory.id}` : `已记住（#${memory.id}）：${memory.content.slice(0, 30)}`,
      writtenLog: {
        type: "memory" as const,
        memoryId: memory.id,
        kind: memory.kind,
        content: memory.content,
      },
    };
  },
});

export const searchMemoriesTool = defineTool({
  name: "search_memories",
  description:
    "检索长期记忆。用户问“我之前说过…/我最近有什么安排/你记得我…”时调用，按关键词或分类查找。",
  inputSchema: z.object({
    keyword: z.string().optional().describe("关键词（匹配内容与标签）"),
    kind: kindSchema.optional().describe("只看某一类记忆"),
    limit: z.number().int().positive().max(50).optional().describe("最多返回数量，默认 10"),
  }),
  execute: async (input, ctx) => {
    const memories = searchMemories(ctx.userId, {
      keyword: input.keyword,
      kind: input.kind as MemoryKind | undefined,
      limit: input.limit ?? 10,
    });
    return {
      result: {
        count: memories.length,
        memories: memories.map((m) => ({
          id: m.id,
          kind: m.kind,
          content: m.content,
          tags: m.tags,
          importance: m.importance,
          updated_at: m.updated_at,
        })),
      },
      display: memories.length ? `已检索到 ${memories.length} 条记忆` : "没有找到相关记忆",
    };
  },
});
