import { getRuntimeValue } from "@/lib/env";

/**
 * Model catalogue — port of ai_advisor.AVAILABLE_MODELS.
 * Sources:
 * - Gemini: https://ai.google.dev/gemini-api/docs/models
 * - DeepSeek: https://api-docs.deepseek.com/quick_start/pricing
 * - Qwen: https://help.aliyun.com/zh/model-studio/models
 */

export interface ModelInfo {
  id: string;
  name: string;
  desc: string;
  multimodal: boolean;
  /** Whether the model reliably supports OpenAI-style tool calling (agent runtime). */
  supportsTools: boolean;
  context: string;
  free: boolean;
}

export interface ProviderInfo {
  name: string;
  models: ModelInfo[];
}

export const AVAILABLE_MODELS: Record<string, ProviderInfo> = {
  qwen: {
    name: "Qwen",
    models: [
      {
        id: "qwen-vl-max-latest",
        name: "Qwen VL Max Latest",
        desc: "Top-tier Qwen multimodal model | Best for image understanding",
        multimodal: true,
        supportsTools: true,
        context: "Long context",
        free: false,
      },
      {
        id: "qwen3-vl-plus",
        name: "Qwen3 VL Plus",
        desc: "Strong multimodal model | Better cost-performance",
        multimodal: true,
        supportsTools: true,
        context: "Long context",
        free: false,
      },
      {
        id: "qwen3.5-plus",
        name: "Qwen 3.5 Plus",
        desc: "High quality general model | Good for conversation & extraction",
        multimodal: false,
        supportsTools: true,
        context: "Long context",
        free: false,
      },
    ],
  },
  gemini: {
    name: "Gemini (Google)",
    models: [
      {
        id: "gemini-2.5-flash",
        name: "Gemini 2.5 Flash",
        desc: "Fast & capable | Free tier available",
        multimodal: true,
        supportsTools: true,
        context: "1M tokens",
        free: true,
      },
      {
        id: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        desc: "Reasoning capable | Free tier available",
        multimodal: true,
        supportsTools: true,
        context: "1M tokens",
        free: true,
      },
    ],
  },
  deepseek: {
    name: "DeepSeek",
    models: [
      {
        id: "deepseek-chat",
        name: "DeepSeek Chat (V3)",
        desc: "Official API chat model | Tool calling supported",
        multimodal: false,
        supportsTools: true,
        context: "128K tokens",
        free: false,
      },
      {
        id: "deepseek-reasoner",
        name: "DeepSeek Reasoner (R1)",
        desc: "Reasoning model | Tool calling unreliable — use deepseek-chat for the agent",
        multimodal: false,
        supportsTools: false,
        context: "128K tokens",
        free: false,
      },
    ],
  },
};

export const DEFAULT_PROVIDER = "deepseek";

export function getDefaultModel(): string {
  return getRuntimeValue("DEEPSEEK_MODEL") ?? "deepseek-chat";
}

export function getModelMeta(provider: string, model: string): ModelInfo | null {
  const info = AVAILABLE_MODELS[provider];
  if (!info) return null;
  return info.models.find((m) => m.id === model) ?? null;
}

export function isValidSelection(provider: string, model: string): boolean {
  const info = AVAILABLE_MODELS[provider];
  return !!info && info.models.some((m) => m.id === model);
}

/**
 * Resolve a client-supplied (provider, model) pair against the catalogue,
 * falling back to the defaults. Shared by all agent endpoints.
 */
export function resolveProviderModel(
  provider: string | undefined,
  model: string | undefined,
): { provider: string; model: string } {
  const p = provider || DEFAULT_PROVIDER;
  if (isValidSelection(p, model || "")) {
    return { provider: p, model: model as string };
  }
  return { provider: DEFAULT_PROVIDER, model: getDefaultModel() };
}
