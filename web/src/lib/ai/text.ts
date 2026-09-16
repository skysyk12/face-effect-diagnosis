import fs from "fs";
import { encodeImageToBase64 } from "@/lib/images";
import { getModelMeta } from "./models";
import { callProvider, chatText, type ProviderResult } from "./providers";

/**
 * Text/vision helpers kept from the Python port: photo metric extraction
 * and face-side detection. These run outside the agent loop (the agent's
 * analyze_photo tool calls extractSkinMetrics).
 */

export function qwenSupportsMultimodal(model: string): boolean {
  const normalized = (model || "").toLowerCase();
  return ["vl", "qvq", "omni"].some((tag) => normalized.includes(tag));
}

/** A model is multimodal when the catalogue says so (qwen ids carry vl/qvq tags). */
export function modelSupportsVision(provider: string, model: string): boolean {
  const meta = getModelMeta(provider, model);
  if (meta) return meta.multimodal;
  if (provider === "qwen") return qwenSupportsMultimodal(model);
  return false;
}

function parseLooseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
  } catch {
    /* fall through to substring extraction */
  }
  try {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}") + 1;
    if (start >= 0 && end > start) {
      const parsed = JSON.parse(text.slice(start, end));
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    }
  } catch {
    /* give up */
  }
  return null;
}

const SKIN_METRICS_PROMPT = `
    你现在是一个皮肤图像解析接口。请分析这张照片，并严格按以下 JSON 格式输出，不要有任何多余文字：
    {
      "redness": int (0-10),
      "acne_count": int,
      "summary": string (简短描述皮肤状况)
    }
    `;

/**
 * Run vision analysis on a photo file. Returns metrics JSON or null when
 * the model can't see images or the call fails.
 */
export async function extractSkinMetrics(
  imagePath: string,
  provider: string,
  model: string,
  timeoutMs?: number,
): Promise<Record<string, unknown> | null> {
  if (!fs.existsSync(imagePath)) return null;

  if (provider === "deepseek" || !modelSupportsVision(provider, model)) {
    return {
      redness: 5,
      acne_count: 0,
      summary: `当前模型 ${model} 不支持图片分析，请切换到多模态模型（如 qwen-vl-max-latest 或 gemini-2.5-flash）。`,
    };
  }

  try {
    const imgData = await encodeImageToBase64(imagePath);
    if (!imgData) return null;

    const result: ProviderResult = await callProvider(
      provider,
      model,
      {
        system: "Return JSON only.",
        messages: [{ role: "user", content: SKIN_METRICS_PROMPT.trim() }],
        images: [{ base64: imgData }],
        responseJson: provider === "gemini",
      },
      timeoutMs,
    );
    if (!result.ok) return null;
    return parseLooseJson(result.content);
  } catch {
    return null;
  }
}

/**
 * Detect whether a photo shows the left or right side of a face.
 * Text-only models answer "unknown" — the filename hint in the caller
 * is the more reliable signal for them.
 */
export async function detectFaceSide(
  imagePath: string,
  provider: string,
  model: string,
  timeoutMs?: number,
): Promise<"left" | "right" | "unknown"> {
  if (!modelSupportsVision(provider, model)) return "unknown";

  const result = await chatText(
    provider,
    model,
    {
      messages: [{ role: "user", content: "请判断照片是左脸还是右脸，只输出 left 或 right 或 unknown" }],
      images: fs.existsSync(imagePath)
        ? [{ base64: (await encodeImageToBase64(imagePath)) ?? "" }].filter((i) => i.base64)
        : undefined,
    },
    timeoutMs,
  );
  if (!result.ok) return "unknown";

  const normalized = (result.content || "").trim().toLowerCase();
  if (normalized.includes("left") && normalized.includes("right")) return "unknown";
  if (normalized.includes("left") || normalized.includes("左")) return "left";
  if (normalized.includes("right") || normalized.includes("右")) return "right";
  if (normalized === "left" || normalized === "right" || normalized === "unknown") {
    return normalized as "left" | "right" | "unknown";
  }
  return "unknown";
}

/** Flatten the user archive into a compact system-prompt block. */
export function buildArchiveContext(archive: Record<string, unknown>): string {
  const keys = [
    "symptoms",
    "triggers",
    "goals",
    "preferences",
    "routines",
    "products",
    "risk_notes",
    "latest_state",
    "follow_up",
  ];
  const lines: string[] = [];
  for (const key of keys) {
    const value = archive[key];
    if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    let text: string;
    if (Array.isArray(value)) {
      text = value.map((v) => String(v).trim()).filter(Boolean).join(", ");
    } else {
      text = String(value).trim();
    }
    if (text) lines.push(`${key}: ${text}`);
  }
  return lines.join("\n");
}
