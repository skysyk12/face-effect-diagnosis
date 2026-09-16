"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { InsightsPayload } from "@/types";

/**
 * Correlations tab — sleep vs redness / acne scatters with Pearson r
 * interpretation, plus the diet-trigger horizontal bars (per-tag average
 * redness, sequential green→pink→mauve fill).
 */

const PINK = "#E8B4BC";
const LAVENDER = "#C9B8D9";
const MAUVE = "#9B7AA0";
const GRID = "#F0E8EC";
const AXIS = "#E0D8DC";

const tooltipStyle = {
  borderRadius: 12,
  border: `1px solid ${AXIS}`,
  background: "var(--lumina-surface, #fff)",
  fontSize: "0.8rem",
};

function rVerdict(r: number | null, metric: "泛红" | "痘痘") {
  if (r === null) return null;
  if (r < -0.3)
    return { text: `✓ 睡得越好${metric}越少`, color: "var(--lumina-green)" };
  if (r > 0.3) return { text: "⚠ 反常模式", color: "var(--lumina-red)" };
  return { text: "○ 关联不明显", color: "var(--lumina-text-tertiary)" };
}

/** legacy sequential scale: redness 0/5/10 → green/pink/mauve */
function triggerFill(avgRedness: number | null): string {
  const v = Math.max(0, Math.min(10, avgRedness ?? 0));
  if (v <= 5) {
    const t = v / 5;
    return mix("#90EE90", PINK, t);
  }
  const t = (v - 5) / 5;
  return mix(PINK, MAUVE, t);
}

function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const pc = pa.map((x, i) => Math.round(x + (pb[i] - x) * t));
  return `#${pc.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export default function CorrelationCharts({ data }: { data: InsightsPayload }) {
  const { correlations, triggers } = data;

  return (
    <div className="space-y-6">
      {correlations ? (
        <>
          <section className="lumina-card" style={{ padding: "1.25rem" }}>
            <h3 className="text-[0.95rem] font-semibold mb-1">睡眠 vs 泛红</h3>
            <p className="text-[0.8rem] mb-3" style={{ color: rVerdict(correlations.sleepRedness.r, "泛红")?.color }}>
              r = {correlations.sleepRedness.r ?? "—"} · {rVerdict(correlations.sleepRedness.r, "泛红")?.text}
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <ScatterChart>
                <CartesianGrid stroke={GRID} />
                <XAxis
                  type="number"
                  dataKey="sleep"
                  name="睡眠"
                  unit="h"
                  tick={{ fontSize: 11, fill: "#86868b" }}
                  axisLine={{ stroke: AXIS }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="redness"
                  name="泛红"
                  tick={{ fontSize: 11, fill: "#86868b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis range={[80, 80]} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ strokeDasharray: "3 3" }}
                  labelFormatter={() => ""}
                />
                <Scatter
                  data={correlations.sleepRedness.points}
                  fill={PINK}
                  fillOpacity={0.7}
                  name="泛红"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </section>

          <section className="lumina-card" style={{ padding: "1.25rem" }}>
            <h3 className="text-[0.95rem] font-semibold mb-1">睡眠 vs 痘痘</h3>
            <p className="text-[0.8rem] mb-3" style={{ color: rVerdict(correlations.sleepAcne.r, "痘痘")?.color }}>
              r = {correlations.sleepAcne.r ?? "—"} · {rVerdict(correlations.sleepAcne.r, "痘痘")?.text}
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <ScatterChart>
                <CartesianGrid stroke={GRID} />
                <XAxis
                  type="number"
                  dataKey="sleep"
                  name="睡眠"
                  unit="h"
                  tick={{ fontSize: 11, fill: "#86868b" }}
                  axisLine={{ stroke: AXIS }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="acne"
                  name="痘痘"
                  tick={{ fontSize: 11, fill: "#86868b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis range={[80, 80]} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: "3 3" }} labelFormatter={() => ""} />
                <Scatter
                  data={correlations.sleepAcne.points}
                  fill={LAVENDER}
                  fillOpacity={0.7}
                  name="痘痘"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </section>
        </>
      ) : (
        <div className="lumina-card" style={{ padding: "2rem", textAlign: "center" }}>
          <p className="text-sm text-[var(--lumina-text-tertiary)]">
            需要至少 3 条同时包含睡眠和皮肤指标的记录才能计算相关性
          </p>
        </div>
      )}

      <section className="lumina-card" style={{ padding: "1.25rem" }}>
        <h3 className="text-[0.95rem] font-semibold mb-3">饮食触发因素</h3>
        {triggers.length === 0 ? (
          <p className="text-sm text-[var(--lumina-text-tertiary)]">
            还没有饮食标签记录 —— 在对话中记日志时带上饮食（如“今天吃了火锅”）即可积累触发因素数据
          </p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={Math.max(100, triggers.length * 35)}>
              <BarChart data={triggers} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid stroke={GRID} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 10]}
                  tick={{ fontSize: 11, fill: "#86868b" }}
                  axisLine={{ stroke: AXIS }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="tag"
                  width={72}
                  tick={{ fontSize: 12, fill: "#6b6b6b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="avgRedness" name="平均泛红" radius={[0, 8, 8, 0]} barSize={20}>
                  {triggers.map((t) => (
                    <Cell key={t.tag} fill={triggerFill(t.avgRedness)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 mt-3">
              {triggers.slice(0, 4).map((t) => (
                <span key={t.tag} className="lumina-chip" style={{ background: "var(--lumina-red-soft-chip)" }}>
                  {t.tag} · 泛红 {t.avgRedness ?? "—"}
                </span>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
