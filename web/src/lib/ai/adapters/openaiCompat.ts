import type { AgentMessage, ToolCall } from "@/lib/agent/types";
import type { ChatRequest, ToolSpec } from "../providers";

/**
 * OpenAI-compatible adapter, shared by DeepSeek and Qwen (DashScope
 * compatible-mode). Maps the neutral AgentMessage/ToolSpec shapes to the
 * `tools` / `tool_calls` / `tool_call_id` wire format and back.
 */

interface OpenAiToolCall {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
}

export function toOpenAiMessages(req: ChatRequest): Record<string, unknown>[] {
  const messages: Record<string, unknown>[] = [];
  if (req.system) messages.push({ role: "system", content: req.system });

  const lastIndex = req.messages.length - 1;
  req.messages.forEach((msg, i) => {
    if (msg.role === "user") {
      const isLast = i === lastIndex && req.images?.length;
      if (isLast) {
        const parts: Record<string, unknown>[] = [{ type: "text", text: msg.content }];
        for (const img of req.images!) {
          parts.push({
            type: "image_url",
            image_url: { url: `data:image/jpeg;base64,${img.base64}` },
          });
        }
        messages.push({ role: "user", content: parts });
      } else {
        messages.push({ role: "user", content: msg.content });
      }
      return;
    }
    if (msg.role === "assistant") {
      const entry: Record<string, unknown> = { role: "assistant", content: msg.content };
      if (msg.toolCalls?.length) {
        entry.tool_calls = msg.toolCalls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: JSON.stringify(c.arguments) },
        }));
      }
      messages.push(entry);
      return;
    }
    // tool result
    messages.push({
      role: "tool",
      content: msg.content,
      tool_call_id: msg.toolCallId ?? "",
    });
  });
  return messages;
}

export function buildOpenAiBody(req: ChatRequest, model: string): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    messages: toOpenAiMessages(req),
    stream: false,
  };
  if (req.tools?.length) {
    body.tools = req.tools.map((t: ToolSpec) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.parameters },
    }));
  }
  if (req.temperature !== undefined) body.temperature = req.temperature;
  if (req.responseJson) body.response_format = { type: "json_object" };
  return body;
}

export function parseToolCallArguments(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* fall through */
  }
  // Malformed arguments — keep the raw text so tool validation can report
  // it back to the model instead of silently dropping the call.
  return { __raw_arguments: raw };
}

export function parseOpenAiResponse(
  data: Record<string, unknown>,
): { content: string; toolCalls: ToolCall[]; finishReason: "stop" | "tool_calls" } {
  const choices = data.choices as
    | { message?: { content?: string | null; tool_calls?: OpenAiToolCall[] }; finish_reason?: string }[]
    | undefined;
  const choice = choices?.[0];
  const message = choice?.message;

  const toolCalls: ToolCall[] = (message?.tool_calls ?? [])
    .filter((c) => c.function?.name)
    .map((c, i) => ({
      id: c.id ?? `call_${i}`,
      name: c.function!.name!,
      arguments: parseToolCallArguments(c.function?.arguments),
    }));

  return {
    content: message?.content ?? "",
    toolCalls,
    finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
  };
}
