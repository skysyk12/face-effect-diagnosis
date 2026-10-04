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
import { chart, chartTooltipStyle, chartTooltipLabelStyle } from "@/lib/chartTokens";
import { Card } from "@/components/ui/card";
import { InView } from "@/lib/motion";

/**
 * Correlations tab — sleep vs redness / acne scatters with Pearson r
 * interpretation, plus the diet-trigger horizontal bars.
 * 触发因素色阶用 CSS color-mix（绿 c4 → 橙 c5 → 粉 c3），明暗主题自适应。
 */

const tick = { fontSize: 11, fill: chart.tick };

function rVerdict(r: number | null, metric: "泛红" | "痘痘") {
  if (r === null) return null;
  if (r < -0.3) return { text: `✓ 睡得越好${metric}越少`, color: "var(--success)" };
  if (r > 0.3) return { text: "⚠ 反常模式", color: "var(--danger)" };
  return { text: "○ 关联不明显", color: "var(--ink-3)" };
}

/** 色阶：泛红 0/5/10 → c4 绿 / c5 橙 / c3 粉（color-mix 主题感知，无需 JS 算 hex） */
function triggerFill(avgRedness: number | null): string {
  const v = Math.max(0, Math.min(10, avgRedness ?? 0));
  if (v <= 5) {
    const pct = Math.round((1 - v / 5) * 100);
    return `color-mix(in srgb, var(--chart-4) ${pct}%, var(--chart-5))`;
  }
  const pct = Math.round((1 - (v - 5) / 5) * 100);
  return `color-mix(in srgb, var(--chart-5) ${pct}%, var(--chart-3))`;
}

export default function CorrelationCharts({ data }: { data: InsightsPayload }) {
  const { correlations, triggers } = data;

  return (
    <div className="space-y-6">
      {correlations ? (
        <>
          <InView>
          <Card className="p-5">
            <h3 className="text-[0.95rem] font-semibold mb-1">睡眠 vs 泛红</h3>
            <p className="text-[0.8rem] mb-3" style={{ color: rVerdict(correlations.sleepRedness.r, "泛红")?.color }}>
              r = {correlations.sleepRedness.r ?? "—"} · {rVerdict(correlations.sleepRedness.r, "泛红")?.text}
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <ScatterChart>
                <CartesianGrid stroke={chart.grid} />
                <XAxis
                  type="number"
                  dataKey="sleep"
                  name="睡眠"
                  unit="h"
                  tick={tick}
                  axisLine={{ stroke: chart.axis }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="redness"
                  name="泛红"
                  tick={tick}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis range={[80, 80]} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  labelStyle={chartTooltipLabelStyle}
                  cursor={{ strokeDasharray: "3 3" }}
                  labelFormatter={() => ""}
                />
                <Scatter
                  data={correlations.sleepRedness.points}
                  fill={chart.c3}
                  fillOpacity={0.7}
                  name="泛红"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </Card>
          </InView>

          <InView>
          <Card className="p-5">
            <h3 className="text-[0.95rem] font-semibold mb-1">睡眠 vs 痘痘</h3>
            <p className="text-[0.8rem] mb-3" style={{ color: rVerdict(correlations.sleepAcne.r, "痘痘")?.color }}>
              r = {correlations.sleepAcne.r ?? "—"} · {rVerdict(correlations.sleepAcne.r, "痘痘")?.text}
            </p>
            <ResponsiveContainer width="100%" height={180}>
              <ScatterChart>
                <CartesianGrid stroke={chart.grid} />
                <XAxis
                  type="number"
                  dataKey="sleep"
                  name="睡眠"
                  unit="h"
                  tick={tick}
                  axisLine={{ stroke: chart.axis }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="acne"
                  name="痘痘"
                  tick={tick}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis range={[80, 80]} />
                <Tooltip
                  contentStyle={chartTooltipStyle}
                  labelStyle={chartTooltipLabelStyle}
                  cursor={{ strokeDasharray: "3 3" }}
                  labelFormatter={() => ""}
                />
                <Scatter
                  data={correlations.sleepAcne.points}
                  fill={chart.c6}
                  fillOpacity={0.7}
                  name="痘痘"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </Card>
          </InView>
        </>
      ) : (
        <InView>
        <Card className="p-8 text-center">
          <p className="text-sm text-ink-3">
            需要至少 3 条同时包含睡眠和皮肤指标的记录才能计算相关性
          </p>
        </Card>
        </InView>
      )}

      <InView>
      <Card className="p-5">
        <h3 className="text-[0.95rem] font-semibold mb-3">饮食触发因素</h3>
        {triggers.length === 0 ? (
          <p className="text-sm text-ink-3">
            还没有饮食标签记录 —— 在对话中记日志时带上饮食（如“今天吃了火锅”）即可积累触发因素数据
          </p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={Math.max(100, triggers.length * 35)}>
              <BarChart data={triggers} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid stroke={chart.grid} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 10]}
                  tick={tick}
                  axisLine={{ stroke: chart.axis }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="tag"
                  width={72}
                  tick={{ fontSize: 12, fill: chart.tick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTooltipLabelStyle} />
                <Bar dataKey="avgRedness" name="平均泛红" radius={[0, 8, 8, 0]} barSize={20}>
                  {triggers.map((t) => (
                    <Cell key={t.tag} fill={triggerFill(t.avgRedness)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 mt-3">
              {triggers.slice(0, 4).map((t) => (
                <span
                  key={t.tag}
                  className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs text-danger"
                >
                  {t.tag} · 泛红 {t.avgRedness ?? "—"}
                </span>
              ))}
            </div>
          </>
        )}
      </Card>
      </InView>
    </div>
  );
}
