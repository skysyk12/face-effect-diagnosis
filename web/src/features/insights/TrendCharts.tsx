"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InsightsPayload } from "@/types";

/**
 * Trend tab — port of ui_insights.py's Altair configs:
 * dual-line metrics, sleep area chart, redness distribution bars,
 * and the 3-point moving-average composed chart.
 */

const PINK = "#E8B4BC";
const LAVENDER = "#C9B8D9";
const MAUVE = "#9B7AA0";
const ROSE = "#D4A5A5";
const LIGHT_GREEN = "#90EE90";
const GRID = "#F0E8EC";
const AXIS = "#E0D8DC";

const dateLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

const tooltipStyle = {
  borderRadius: 12,
  border: `1px solid ${AXIS}`,
  background: "var(--lumina-surface, #fff)",
  fontSize: "0.8rem",
};

export default function TrendCharts({ data }: { data: InsightsPayload }) {
  const hasMA = data.series.filter((s) => s.rednessMA !== null).length >= 2;

  return (
    <div className="space-y-6">
      <section className="lumina-card" style={{ padding: "1.25rem" }}>
        <h3 className="text-[0.95rem] font-semibold mb-3">皮肤指标走势</h3>
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={data.series}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={dateLabel}
              tick={{ fontSize: 11, fill: "#86868b" }}
              axisLine={{ stroke: AXIS }}
              tickLine={false}
            />
            <YAxis tick={{ fontSize: 11, fill: "#86868b" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => String(l)} />
            <Line
              type="monotone"
              dataKey="redness"
              name="泛红"
              stroke={PINK}
              strokeWidth={3}
              dot={{ r: 3, fill: PINK }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="acne"
              name="痘痘"
              stroke={LAVENDER}
              strokeWidth={3}
              strokeDasharray="6 4"
              dot={{ r: 3, fill: LAVENDER }}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </section>

      <section className="lumina-card" style={{ padding: "1.25rem" }}>
        <h3 className="text-[0.95rem] font-semibold mb-3">睡眠规律</h3>
        <ResponsiveContainer width="100%" height={150}>
          <ComposedChart data={data.series}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={dateLabel}
              tick={{ fontSize: 11, fill: "#86868b" }}
              axisLine={{ stroke: AXIS }}
              tickLine={false}
            />
            <YAxis domain={[0, 12]} tick={{ fontSize: 11, fill: "#86868b" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="sleep"
              name="睡眠"
              stroke={LAVENDER}
              strokeWidth={2}
              fill={LAVENDER}
              fillOpacity={0.3}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="sleep"
              name="睡眠"
              stroke={LAVENDER}
              strokeWidth={2}
              dot={{ r: 3, fill: MAUVE }}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </section>

      <section className="lumina-card" style={{ padding: "1.25rem" }}>
        <h3 className="text-[0.95rem] font-semibold mb-3">泛红程度分布</h3>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={data.distribution}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis
              dataKey="level"
              tick={{ fontSize: 12, fill: "#6b6b6b" }}
              axisLine={{ stroke: AXIS }}
              tickLine={false}
            />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#86868b" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="count" name="天数" radius={[8, 8, 0, 0]}>
              {data.distribution.map((entry) => (
                <Cell
                  key={entry.level}
                  fill={entry.level === "低" ? LIGHT_GREEN : entry.level === "中" ? PINK : MAUVE}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </section>

      {hasMA && (
        <section className="lumina-card" style={{ padding: "1.25rem" }}>
          <h3 className="text-[0.95rem] font-semibold mb-3">趋势总览（3 点移动平均）</h3>
          <ResponsiveContainer width="100%" height={150}>
            <ComposedChart data={data.series}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={dateLabel}
                tick={{ fontSize: 11, fill: "#86868b" }}
                axisLine={{ stroke: AXIS }}
                tickLine={false}
              />
              <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: "#86868b" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area
                type="monotone"
                dataKey="rednessMA"
                name="移动平均"
                stroke={PINK}
                strokeWidth={2}
                fill={PINK}
                fillOpacity={0.2}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="redness"
                name="当日泛红"
                stroke="transparent"
                dot={{ r: 3.5, fill: ROSE }}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </section>
      )}
    </div>
  );
}
