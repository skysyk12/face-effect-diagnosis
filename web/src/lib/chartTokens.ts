/**
 * 图表色板令牌 —— recharts 统一从这里取色，替代硬编码 hex。
 * 值为 CSS 变量引用（SVG presentation attribute 支持 var()，明暗主题自动切换）。
 */
export const chart = {
  c1: "var(--chart-1)",
  c2: "var(--chart-2)",
  c3: "var(--chart-3)",
  c4: "var(--chart-4)",
  c5: "var(--chart-5)",
  c6: "var(--chart-6)",
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
  tick: "var(--chart-tick)",
} as const;
