import fs from "fs";
import { encodeImageToBase64 } from "@/lib/images";
import { resolveImagePath } from "@/lib/paths";
import { getPhotoById } from "@/lib/db";
import { callProvider, callProviderStream } from "@/lib/ai/providers";
import { getModelMeta } from "@/lib/ai/models";
import { modelSupportsVision } from "@/lib/ai/text";
import {
  appendMessage,
  getConversationMessages,
  touchConversation,
} from "@/lib/db/conversations";
import type {
  AgentMessage,
  TurnEvent,
  WrittenLogData,
} from "./types";
import { buildSystemPrompt } from "./context";
import { AGENT_TOOLS, TOOL_START_LABELS } from "./tools";
import { toolSpecs, type ToolContext } from "./tools/registry";

/**
 * The agent loop — the app's harness. One turn:
 *   user message → model (with tools) → tool calls → results → model …
 * until a plain assistant reply or the iteration cap. Everything the model
 * does is persisted to the conversation, and the client gets a structured
 * event log plus any data the tools wrote.
 */

const MAX_ITERATIONS = 8;
const HISTORY_LIMIT = 40;

export interface AgentTurnResponse {
  conversationId: number;
  userMessageId: number;
  assistantMessage: AgentMessage;
  events: TurnEvent[];
  writtenData: WrittenLogData[];
}

export interface AgentTurnParams {
  conversationId: number;
  userText: string;
  photoIds?: number[];
  provider: string;
  model: string;
  userId: number;
  /** live event sink — every pushed event is also forwarded here (SSE mode) */
  onEvent?: (e: TurnEvent) => void;
  /** stream assistant text token-by-token (assistant_delta events) */
  stream?: boolean;
}

interface PendingImage {
  base64: string;
  photoId: number;
}

/**
 * The history window (last N messages) can start or end in the middle of
 * a tool-call sequence. Providers reject that ("tool messages must follow
 * an assistant tool_calls message" / unanswered tool_calls). Repair the
 * window: drop tool messages whose call isn't in the window, and strip
 * tool_calls from assistant messages whose answers were cut off.
 */
function sanitizeHistory(history: AgentMessage[]): AgentMessage[] {
  const callIdsInWindow = new Set<string>();
  for (const m of history) {
    if (m.role === "assistant" && m.toolCalls) {
      for (const c of m.toolCalls) callIdsInWindow.add(c.id);
    }
  }

  const answeredCallIds = new Set<string>();
  const kept: AgentMessage[] = [];
  for (const m of history) {
    if (m.role === "tool") {
      if (m.toolCallId && callIdsInWindow.has(m.toolCallId)) {
        answeredCallIds.add(m.toolCallId);
        kept.push(m);
      }
      // orphan tool message (its assistant tool_calls was cut off) → drop
      continue;
    }
    kept.push(m);
  }

  return kept.map((m) => {
    if (m.role === "assistant" && m.toolCalls) {
      const remaining = m.toolCalls.filter((c) => answeredCallIds.has(c.id));
      if (remaining.length !== m.toolCalls.length) {
        return remaining.length
          ? { ...m, toolCalls: remaining }
          : { role: "assistant" as const, content: m.content };
      }
    }
    return m;
  });
}

async function resolvePhotoImages(
  photoIds: number[],
  vision: boolean,
): Promise<{ images: { base64: string }[]; note: string | null }> {
  const valid: number[] = [];
  const images: { base64: string }[] = [];
  if (!vision) {
    for (const id of photoIds) {
      const photo = getPhotoById(id);
      if (photo) valid.push(id);
    }
    const note =
      valid.length > 0
        ? `\n\n[系统注：用户随本消息上传了 ${valid.length} 张照片（photo_id: ${valid.join(", ")}）。当前模型为纯文本模型，无法直接查看图片；可向用户说明并建议切换多模态模型，或用 list_photos 查询照片档案。]`
        : null;
    return { images: [], note };
  }
  for (const id of photoIds) {
    const photo = getPhotoById(id);
    if (!photo) continue;
    const abs = resolveImagePath(photo.file_path);
    if (!abs || !fs.existsSync(abs)) continue;
    try {
      const base64 = await encodeImageToBase64(abs);
      if (base64) {
        images.push({ base64 });
        valid.push(id);
      }
    } catch {
      /* skip unreadable photo */
    }
  }
  const note =
    valid.length > 0
      ? `\n\n[系统注：本消息附带 ${valid.length} 张照片（photo_id: ${valid.join(", ")}），可用 analyze_photo 对其进行分析。]`
      : null;
  return { images, note };
}

export async function runAgentTurn(params: AgentTurnParams): Promise<AgentTurnResponse> {
  const { conversationId, userText, photoIds, provider, model, userId } = params;

  const events: TurnEvent[] = [];
  const writtenData: WrittenLogData[] = [];
  let seq = 0;
  const pushEvent = (event: Omit<TurnEvent, "seq">) => {
    const e = { seq: seq++, ...event };
    events.push(e);
    params.onEvent?.(e);
  };
  // Live text chunks stream out but are NOT collected into `events`
  // (they would flood the non-streaming JSON response with deltas).
  const emitDelta = (delta: string) => {
    params.onEvent?.({ seq: seq++, type: "assistant_delta", delta, display: "" });
  };

  // Models without reliable tool calling cannot drive the loop at all.
  const meta = getModelMeta(provider, model);
  if (meta && !meta.supportsTools) {
    const text = `当前模型 ${model} 不支持工具调用，无法运行 Agent。请在左侧切换到 deepseek-flash（或换用其他支持工具调用的模型）。`;
    const userMessageId = appendMessage(conversationId, { role: "user", content: userText, photoIds });
    const assistantMessage: AgentMessage = { role: "assistant", content: text };
    appendMessage(conversationId, assistantMessage);
    pushEvent({ type: "error", display: `模型 ${model} 不支持工具调用` });
    return { conversationId, userMessageId, assistantMessage, events, writtenData };
  }

  const vision = modelSupportsVision(provider, model);
  const { images, note } = photoIds?.length
    ? await resolvePhotoImages(photoIds, vision)
    : { images: [], note: null };

  const userContent = note ? `${userText}${note}` : userText;
  const userMessageId = appendMessage(conversationId, {
    role: "user",
    content: userContent,
    photoIds,
  });

  const system = buildSystemPrompt(userId, provider, model, userText);
  const tools = toolSpecs(AGENT_TOOLS);
  const toolContext: ToolContext = { userId, provider, model };

  let history: AgentMessage[] = sanitizeHistory(
    getConversationMessages(conversationId, HISTORY_LIMIT),
  );
  let assistantMessage: AgentMessage = { role: "assistant", content: "" };

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const request = {
      system,
      messages: history,
      tools,
      // images ride along only while the last message is still the user's
      images: iteration === 0 && images.length ? images : undefined,
    };
    const result = params.stream
      ? await callProviderStream(provider, model, request, emitDelta, 60_000)
      : await callProvider(provider, model, request, 60_000);

    if (!result.ok) {
      const text = `抱歉，AI 调用失败（${result.error.kind}）：${result.error.message}`;
      assistantMessage = { role: "assistant", content: text };
      appendMessage(conversationId, assistantMessage);
      pushEvent({ type: "error", display: `AI 调用失败：${result.error.message}` });
      break;
    }

    if (result.toolCalls.length === 0) {
      assistantMessage = { role: "assistant", content: result.content };
      appendMessage(conversationId, assistantMessage);
      pushEvent({ type: "assistant_message", display: "回复完成" });
      break;
    }

    // Model requested tool executions — persist and run them.
    const assistantWithCalls: AgentMessage = {
      role: "assistant",
      content: result.content,
      toolCalls: result.toolCalls,
    };
    appendMessage(conversationId, assistantWithCalls);
    history.push(assistantWithCalls);

    for (const call of result.toolCalls) {
      pushEvent({
        type: "tool_start",
        toolName: call.name,
        display: TOOL_START_LABELS[call.name] ?? `正在执行 ${call.name}…`,
      });

      const tool = AGENT_TOOLS[call.name];
      let output: Awaited<ReturnType<typeof tool.execute>> | { result: unknown; display: string };

      if (!tool) {
        output = { result: { error: `Unknown tool: ${call.name}` }, display: `未知工具 ${call.name}` };
      } else {
        const parsed = tool.inputSchema.safeParse(call.arguments);
        if (!parsed.success) {
          const issues = parsed.error.issues
            .map((i) => `${i.path.join(".") || "参数"}: ${i.message}`)
            .join("; ");
          output = {
            result: { error: `参数校验失败: ${issues}` },
            display: `${call.name} 参数无效`,
          };
        } else {
          try {
            output = await tool.execute(parsed.data, toolContext);
          } catch (e) {
            output = {
              result: { error: `工具执行出错: ${e instanceof Error ? e.message : String(e)}` },
              display: `${call.name} 执行出错`,
            };
          }
        }
      }

      if ("writtenLog" in output && output.writtenLog) {
        writtenData.push(output.writtenLog);
      }

      const toolMessage: AgentMessage = {
        role: "tool",
        content: JSON.stringify(output.result),
        toolCallId: call.id,
        toolName: call.name,
      };
      appendMessage(conversationId, toolMessage);
      history.push(toolMessage);

      const resultObj = output.result as { error?: string } | null;
      pushEvent({
        type: "tool_end",
        toolName: call.name,
        ok: !(resultObj && typeof resultObj === "object" && "error" in resultObj && resultObj.error),
        display: output.display,
      });
    }
  }

  // Iteration cap reached without a final reply — say so honestly.
  if (!events.some((e) => e.type === "assistant_message" || e.type === "error") && !assistantMessage.content) {
    assistantMessage = {
      role: "assistant",
      content: "抱歉，这轮操作太复杂（工具调用次数达到上限），请拆成更小的请求再试。",
    };
    appendMessage(conversationId, assistantMessage);
    pushEvent({ type: "error", display: "达到工具调用次数上限" });
  }

  touchConversation(conversationId);

  return { conversationId, userMessageId, assistantMessage, events, writtenData };
}
