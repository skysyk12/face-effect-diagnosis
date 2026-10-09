import fs from "fs";
import { encodeImageToBase64 } from "@/lib/images";
import { callProvider } from "./providers";
import { parseLooseJson } from "./json";
import type { ComparisonResult } from "@/lib/db/comparisons";

/**
 * Phase 10：双图随访对比。一次 vision call 同时看两张照片（复用
 * callProvider 多图能力，零 adapter 改动），输出结构化对比结果。
 */

const COMPARE_PROMPT = `
你现在是一个皮肤随访对比接口。用户做了两次皮肤记录，第一张是【之前】，第二张是【之后】。
请逐项对比两张照片，并严格按以下 JSON 格式输出，不要有任何多余文字：
{
  "comparable": bool,
  "reason": string（仅 comparable=false 时填：为什么两张照片不适合直接对比，如部位/朝向明显不一致）,
  "overall": "improved" | "worsened" | "stable" | "unclear",
  "metrics": {
    "redness": { "before": int 0-10, "after": int 0-10, "delta": int },
    "acne": { "before": int, "after": int, "delta": int }
  },
  "findings": [string]（2-4 条具体观察，如"左颊泛红范围缩小"）,
  "narrative": string（≤120 字的整体结论，口语化、不做疗效承诺）,
  "caveats": string（必填：光线/角度/妆态等可能影响判断的混杂因素）
}
要求：
- 泛红沿用 0-10 口径；delta = after - before（负值=好转）。
- 可比性硬校验：若两张照片拍摄部位/朝向明显不一致（如一张左脸一张右脸、一张全脸一张局部特写），输出 comparable=false 并在 reason 说明，metrics 可给 null。
- 拿不准时 overall 用 "unclear"，不要硬下结论。
- 不使用"治愈/疗效"等医疗措辞。`;

const OVERALLS = ["improved", "worsened", "stable", "unclear"] as const;

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** 模型输出 → 受控 ComparisonResult（字段缺失给安全兜底，overall 非法 → unclear）。 */
export function normalizeComparisonResult(raw: Record<string, unknown>): ComparisonResult {
  const comparable = raw.comparable !== false;
  const metrics = (raw.metrics ?? {}) as Record<string, Record<string, unknown>>;
  const metricOf = (m: Record<string, unknown> | undefined) => ({
    before: num(m?.before),
    after: num(m?.after),
    delta: num(m?.delta),
  });
  const overall = OVERALLS.includes(raw.overall as (typeof OVERALLS)[number])
    ? (raw.overall as ComparisonResult["overall"])
    : "unclear";
  return {
    comparable,
    ...(comparable
      ? {}
      : { reason: typeof raw.reason === "string" && raw.reason ? raw.reason : "两张照片部位或朝向不一致" }),
    overall: comparable ? overall : "unclear",
    metrics: {
      redness: metricOf(metrics.redness),
      acne: metricOf(metrics.acne),
    },
    findings: Array.isArray(raw.findings)
      ? raw.findings.map((f) => String(f).trim()).filter(Boolean).slice(0, 6)
      : [],
    narrative: typeof raw.narrative === "string" ? raw.narrative.trim().slice(0, 200) : "",
    caveats:
      typeof raw.caveats === "string" && raw.caveats.trim()
        ? raw.caveats.trim()
        : "不同光线/角度下的照片对比仅供参考。",
  };
}

/**
 * 双图对比：读取两个文件 → base64 → 一次 vision call → 校验归一化。
 * 失败（文件缺失 / 调用失败 / JSON 解析失败）返回 null。
 */
export async function comparePhotosViaModel(
  beforePath: string,
  afterPath: string,
  provider: string,
  model: string,
  timeoutMs = 45_000,
): Promise<ComparisonResult | null> {
  if (!fs.existsSync(beforePath) || !fs.existsSync(afterPath)) return null;
  try {
    const [beforeB64, afterB64] = await Promise.all([
      encodeImageToBase64(beforePath),
      encodeImageToBase64(afterPath),
    ]);
    if (!beforeB64 || !afterB64) return null;

    const result = await callProvider(
      provider,
      model,
      {
        system: "Return JSON only.",
        messages: [{ role: "user", content: COMPARE_PROMPT.trim() }],
        images: [{ base64: beforeB64 }, { base64: afterB64 }],
        responseJson: provider === "gemini",
      },
      timeoutMs,
    );
    if (!result.ok) return null;

    const parsed = parseLooseJson(result.content);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeComparisonResult(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}
