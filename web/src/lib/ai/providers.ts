import { getRuntimeValue } from "@/lib/env";
import type { ToolCall } from "@/lib/agent/types";
import {
  buildOpenAiBody,
  createOpenAiStreamParser,
  parseOpenAiResponse,
} from "./adapters/openaiCompat";
import { buildGeminiPayload, parseGeminiResponse } from "./adapters/gemini";

/**
 * Provider layer — typed single entry point for all model calls.
 *
 *   callProvider(provider, model, request) → ProviderResult
 *
 * replaces the old `[string, boolean]` tuple callers: errors are now a
 * discriminated union (no_key / http / parse / aborted) instead of
 * truncated text, and tool calling is a first-class feature.
 */

export const DEFAULT_TIMEOUT_MS = 60_000;

export type ProviderErrorKind = "no_key" | "http" | "parse" | "aborted";

export type ProviderResult =
  | { ok: true; content: string; toolCalls: ToolCall[]; finishReason: "stop" | "tool_calls" }
  | { ok: false; error: { kind: ProviderErrorKind; message: string; status?: number } };

/** Provider-neutral tool definition (JSON Schema parameters). */
export interface ToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatRequest {
  /** conversation messages (system goes in `system`, not here) */
  messages: import("@/lib/agent/types").AgentMessage[];
  system?: string;
  tools?: ToolSpec[];
  /** inline JPEG images attached to the last user message */
  images?: { base64: string }[];
  temperature?: number;
  /** ask for JSON output where the provider supports it */
  responseJson?: boolean;
}

export type ProviderId = "qwen" | "gemini" | "deepseek";

// ===== Gemini endpoint (direct or Cloudflare worker proxy) =====

const GEMINI_PROXY_URL = "https://gemini-proxy.sunyongkang.workers.dev";

function geminiShouldUseProxy(): boolean {
  const val = getRuntimeValue("GEMINI_API_ENDPOINT") || getRuntimeValue("GEMINI_PROXY_ENDPOINT");
  if (!val) return false;
  const normalized = val.trim().toLowerCase();
  return !["0", "false", "off", "none"].includes(normalized);
}

function geminiGetBaseUrl(apiVersion = "v1beta"): string {
  if (geminiShouldUseProxy()) {
    const proxyUrl =
      getRuntimeValue("GEMINI_API_ENDPOINT") ||
      getRuntimeValue("GEMINI_PROXY_ENDPOINT") ||
      GEMINI_PROXY_URL;
    const host = proxyUrl
      .trim()
      .replace(/^https:\/\//, "")
      .replace(/^http:\/\//, "")
      .split("/")[0];
    return `https://${host}/${apiVersion}`;
  }
  return `https://generativelanguage.googleapis.com/${apiVersion}`;
}

// ===== Shared fetch with error classification =====

type FetchOutcome =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: { kind: ProviderErrorKind; message: string; status?: number } };

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<FetchOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      return {
        ok: false,
        error: {
          kind: "http",
          message: `HTTP ${resp.status}: ${text.slice(0, 500)}`,
          status: resp.status,
        },
      };
    }
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      return { ok: true, data };
    } catch {
      return { ok: false, error: { kind: "parse", message: `Non-JSON response: ${text.slice(0, 200)}` } };
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      return { ok: false, error: { kind: "aborted", message: `Request timed out after ${timeoutMs}ms` } };
    }
    return {
      ok: false,
      error: { kind: "http", message: e instanceof Error ? e.message : String(e) },
    };
  } finally {
    clearTimeout(timer);
  }
}

// ===== Provider entry point =====

export async function callProvider(
  provider: string,
  model: string,
  req: ChatRequest,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ProviderResult> {
  if (provider === "deepseek") {
    const apiKey = getRuntimeValue("DEEPSEEK_API_KEY");
    if (!apiKey) {
      return { ok: false, error: { kind: "no_key", message: "DEEPSEEK_API_KEY not configured" } };
    }
    const outcome = await postJson(
      "https://api.deepseek.com/chat/completions",
      { Authorization: `Bearer ${apiKey}` },
      buildOpenAiBody(req, model),
      timeoutMs,
    );
    return finish(outcome, parseOpenAiResponse);
  }

  if (provider === "qwen") {
    const apiKey = getRuntimeValue("DASHSCOPE_API_KEY") || getRuntimeValue("QWEN_API_KEY");
    if (!apiKey) {
      return {
        ok: false,
        error: { kind: "no_key", message: "DASHSCOPE_API_KEY (or QWEN_API_KEY) not configured" },
      };
    }
    const url =
      getRuntimeValue("QWEN_API_ENDPOINT") ??
      "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
    const outcome = await postJson(
      url,
      { Authorization: `Bearer ${apiKey}` },
      buildOpenAiBody(req, model),
      timeoutMs,
    );
    return finish(outcome, parseOpenAiResponse);
  }

  if (provider === "gemini") {
    const apiKey = getRuntimeValue("GOOGLE_API_KEY");
    if (!apiKey) {
      return { ok: false, error: { kind: "no_key", message: "GOOGLE_API_KEY not configured" } };
    }
    const url = `${geminiGetBaseUrl()}/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const outcome = await postJson(url, {}, buildGeminiPayload(req), timeoutMs);
    return finish(outcome, parseGeminiResponse);
  }

  return { ok: false, error: { kind: "http", message: `Unknown provider: ${provider}` } };
}

function finish(
  outcome: FetchOutcome,
  parse: (data: Record<string, unknown>) => { content: string; toolCalls: ToolCall[]; finishReason: "stop" | "tool_calls" },
): ProviderResult {
  if (!outcome.ok) return { ok: false, error: outcome.error };
  try {
    return { ok: true, ...parse(outcome.data) };
  } catch (e) {
    return {
      ok: false,
      error: { kind: "parse", message: `Failed to parse response: ${e instanceof Error ? e.message : String(e)}` },
    };
  }
}

/**
 * Streaming variant of callProvider. DeepSeek/Qwen use the OpenAI-compatible
 * SSE stream and fire `onDelta` per content chunk; other providers fall back
 * to a buffered call and emit the full content as a single delta.
 */
export async function callProviderStream(
  provider: string,
  model: string,
  req: ChatRequest,
  onDelta: (delta: string) => void,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<ProviderResult> {
  if (provider === "deepseek" || provider === "qwen") {
    const apiKey =
      provider === "deepseek"
        ? getRuntimeValue("DEEPSEEK_API_KEY")
        : getRuntimeValue("DASHSCOPE_API_KEY") || getRuntimeValue("QWEN_API_KEY");
    if (!apiKey) {
      return {
        ok: false,
        error: {
          kind: "no_key",
          message:
            provider === "deepseek"
              ? "DEEPSEEK_API_KEY not configured"
              : "DASHSCOPE_API_KEY (or QWEN_API_KEY) not configured",
        },
      };
    }
    const url =
      provider === "deepseek"
        ? "https://api.deepseek.com/chat/completions"
        : (getRuntimeValue("QWEN_API_ENDPOINT") ??
          "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(buildOpenAiBody(req, model, true)),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const text = await resp.text();
        return {
          ok: false,
          error: {
            kind: "http",
            message: `HTTP ${resp.status}: ${text.slice(0, 500)}`,
            status: resp.status,
          },
        };
      }
      if (!resp.body) {
        return { ok: false, error: { kind: "parse", message: "Empty stream body" } };
      }
      const parser = createOpenAiStreamParser(onDelta);
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.feed(decoder.decode(value, { stream: true }));
      }
      parser.flush();
      return { ok: true, ...parser.result() };
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        return {
          ok: false,
          error: { kind: "aborted", message: `Request timed out after ${timeoutMs}ms` },
        };
      }
      return {
        ok: false,
        error: { kind: "http", message: e instanceof Error ? e.message : String(e) },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Non-streaming fallback (Gemini & unknown providers): one delta at the end.
  const result = await callProvider(provider, model, req, timeoutMs);
  if (result.ok && result.content) onDelta(result.content);
  return result;
}

/** Plain text call (no tools) — convenience wrapper for simple prompts. */
export async function chatText(
  provider: string,
  model: string,
  req: ChatRequest,
  timeoutMs?: number,
): Promise<ProviderResult> {
  return callProvider(provider, model, { ...req, tools: undefined }, timeoutMs);
}
