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
