/**
 * Shared domain constants — canonical values stored directly in the DB
 * (products.category etc.). Kept in one place so routes, agent tool schemas
 * and the frontend all agree on the same vocabulary.
 */

export const PRODUCT_CATEGORIES = [
  "洁面",
  "爽肤水",
  "精华",
  "面霜",
  "防晒",
  "专项护理",
  "面膜",
  "眼霜",
  "去角质",
  "其他",
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CATEGORY_EMOJI: Record<string, string> = {
  洁面: "🧼",
  爽肤水: "💧",
  精华: "✨",
  面霜: "🧴",
  防晒: "☀️",
  专项护理: "💊",
  面膜: "🎭",
  眼霜: "👁️",
  去角质: "🌟",
  其他: "📦",
};

export const ROUTINE_TYPES = ["morning", "evening"] as const;
export type RoutineType = (typeof ROUTINE_TYPES)[number];

export const ROUTINE_TYPE_LABELS: Record<RoutineType, string> = {
  morning: "早安流程",
  evening: "晚安流程",
};

export const MEMORY_KINDS = ["fact", "preference", "episode", "insight", "plan"] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_KIND_LABELS: Record<MemoryKind, string> = {
  fact: "事实",
  preference: "偏好",
  episode: "经历",
  insight: "洞察",
  plan: "计划",
};

export const MEMORY_SOURCE_LABELS: Record<string, string> = {
  agent: "AI 记住",
  extractor: "自动提取",
  manual: "手动添加",
};
