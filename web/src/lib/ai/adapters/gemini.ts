import type { AgentMessage, ToolCall } from "@/lib/agent/types";
import type { ChatRequest } from "../providers";

/**
 * Gemini adapter — maps the neutral AgentMessage/ToolSpec shapes to
 * generateContent's contents (user/model roles, functionCall /
 * functionResponse parts) and tools (functionDeclarations).
 *
 * Gemini does not return call ids; they are synthesized as
 * `gemini_<index>` and matched back by name when sending responses.
 */

interface GeminiPayload extends Record<string, unknown> {}

function parseToolResultContent(content: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* fall through */
  }
  return { result: content };
}

export function buildGeminiPayload(req: ChatRequest): GeminiPayload {
  const contents: Record<string, unknown>[] = [];
  const lastIndex = req.messages.length - 1;

  req.messages.forEach((msg: AgentMessage, i: number) => {
    if (msg.role === "user") {
      const parts: Record<string, unknown>[] = [];
      if (msg.content) parts.push({ text: msg.content });
      if (i === lastIndex && req.images?.length) {
        for (const img of req.images) {
          parts.push({ inline_data: { mime_type: "image/jpeg", data: img.base64 } });
        }
      }
      contents.push({ role: "user", parts });
      return;
    }
    if (msg.role === "assistant") {
      const parts: Record<string, unknown>[] = [];
      if (msg.content) parts.push({ text: msg.content });
      for (const call of msg.toolCalls ?? []) {
        parts.push({ functionCall: { name: call.name, args: call.arguments } });
      }
      contents.push({ role: "model", parts });
      return;
    }
    // tool result → functionResponse (matched by name, not id)
    contents.push({
      role: "user",
      parts: [
        {
          functionResponse: {
            name: msg.toolName ?? "tool",
            response: parseToolResultContent(msg.content),
          },
        },
      ],
    });
  });

  const payload: GeminiPayload = { contents };
  if (req.system) payload.systemInstruction = { parts: [{ text: req.system }] };
  if (req.tools?.length) {
    payload.tools = [
      {
        functionDeclarations: req.tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        })),
      },
    ];
  }
  const generationConfig: Record<string, unknown> = {};
  if (req.temperature !== undefined) generationConfig.temperature = req.temperature;
  if (req.responseJson) generationConfig.responseMimeType = "application/json";
  if (Object.keys(generationConfig).length) payload.generationConfig = generationConfig;
  return payload;
}

export function parseGeminiResponse(
  data: Record<string, unknown>,
): { content: string; toolCalls: ToolCall[]; finishReason: "stop" | "tool_calls" } {
  const candidates = data.candidates as
    | { content?: { parts?: Record<string, unknown>[] } }[]
    | undefined;
  const parts = candidates?.[0]?.content?.parts ?? [];

  const texts: string[] = [];
  const toolCalls: ToolCall[] = [];
  for (const part of parts) {
    if (typeof part.text === "string" && part.text) texts.push(part.text);
    const fc = part.functionCall as { name?: string; args?: Record<string, unknown> } | undefined;
    if (fc?.name) {
      toolCalls.push({
        id: `gemini_${toolCalls.length}`,
        name: fc.name,
        arguments: fc.args ?? {},
      });
    }
  }

  return {
    content: texts.join("\n"),
    toolCalls,
    finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
  };
}
