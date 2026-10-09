import { chatText } from "@/lib/ai/providers";
import { parseLooseJson } from "@/lib/ai/json";
import { buildArchiveContext } from "@/lib/ai/text";
import { getUserArchive } from "@/lib/db";
import {
  addMemory,
  listMemories,
  supersedeMemory,
  type MemoryKind,
} from "@/lib/db/memories";

/**
 * Turn 后异步记忆提取器（Phase 9）。fire-and-forget：绝不抛错、绝不阻塞
 * 回合响应。与 Agent 主动 save_memory 互补——Agent 记显式意图，提取器
 * 捞对话里的隐性要点，带现有记忆清单去重，模型可输出空数组。
 */

const KINDS: MemoryKind[] = ["fact", "preference", "episode", "insight", "plan"];

export interface ExtractParams {
  userId: number;
  provider: string;
  model: string;
  conversationId: number;
  userText: string;
  assistantText: string;
}

export async function extractMemoriesAfterTurn(params: ExtractParams): Promise<void> {
  const { userId, provider, model, conversationId, userText, assistantText } = params;
  try {
    const existing = listMemories(userId, { status: "active", limit: 20 });
    const existingBlock = existing.length
      ? existing.map((m) => `#${m.id} [${m.kind}] ${m.content}`).join("\n")
      : "（暂无）";
    const archiveSummary = buildArchiveContext(getUserArchive(userId)).slice(0, 300) || "（暂无）";

    const prompt = `你是记忆提取器。从下面这轮护肤顾问对话中，挑出值得长期记住的用户信息（跨会话有用）。

## 已有长期记忆（避免重复；如新信息与之矛盾，把旧 id 放入 superseded_ids）
${existingBlock}

## 用户档案摘要（档案已有的稳定属性不要重复提取）
${archiveSummary}

## 本轮对话
用户：${userText.slice(0, 500)}
AI：${assistantText.slice(0, 500)}

## 提取规则
- 只记用户的事实，不记 AI 说的话、建议或寒暄
- 五分类：fact=事实 / preference=偏好 / episode=经历事件 / insight=感悟洞察 / plan=计划安排
- 当日的量化数据（泛红分数、痘痘数、睡眠时长等）不要提取——它们已存入每日记录
- content 用第三人称、自包含、带时间语境（如“用户计划2026年11月去海边出差一周”），不超过 60 字
- 每条附 2-4 个检索标签；importance 1-5（默认 3，健康风险/强约束给 4-5）
- 没有值得记住的内容就输出空数组，不要硬凑

严格输出 JSON（不要任何多余文字）：
{"memories": [{"content": "...", "kind": "fact|preference|episode|insight|plan", "tags": ["..."], "importance": 3}], "superseded_ids": []}`;

    const result = await chatText(
      provider,
      model,
      { messages: [{ role: "user", content: prompt }], responseJson: true, temperature: 0.2 },
      30_000,
    );
    if (!result.ok) return;
    const parsed = parseLooseJson(result.content);
    if (!parsed) return;

    const list = Array.isArray(parsed.memories) ? parsed.memories : [];
    for (const item of list.slice(0, 5)) {
      const m = item as Record<string, unknown>;
      const content = typeof m.content === "string" ? m.content.trim() : "";
      const kind = KINDS.includes(m.kind as MemoryKind) ? (m.kind as MemoryKind) : null;
      if (!content || content.length < 6 || !kind) continue;
      const tags = Array.isArray(m.tags)
        ? m.tags.filter((t): t is string => typeof t === "string")
        : [];
      addMemory({
        user_id: userId,
        kind,
        content,
        tags,
        source: "extractor",
        source_ref: `conv:${conversationId}`,
        importance: typeof m.importance === "number" ? m.importance : 3,
      });
    }

    if (Array.isArray(parsed.superseded_ids)) {
      for (const raw of parsed.superseded_ids) {
        const id = Number(raw);
        if (Number.isInteger(id) && id > 0) supersedeMemory(id, userId);
      }
    }
  } catch {
    /* fire-and-forget: 提取失败不影响主流程 */
  }
}
