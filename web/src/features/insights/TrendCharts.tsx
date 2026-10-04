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
import { chart, chartTooltipStyle, chartTooltipLabelStyle } from "@/lib/chartTokens";
import { Card } from "@/components/ui/card";
import { InView } from "@/lib/motion";

/**
 * Trend tab — dual-line metrics, sleep area chart, redness distribution bars,
 * and the 3-point moving-average composed chart. 色板全部走 chart 令牌。
 */

const dateLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

const tick = { fontSize: 11, fill: chart.tick };

export default function TrendCharts({ data }: { data: InsightsPayload }) {
  const hasMA = data.series.filter((s) => s.rednessMA !== null).length >= 2;

  return (
    <div className="space-y-6">
      <InView>
      <Card className="p-5">
        <h3 className="text-[0.95rem] font-semibold mb-3">皮肤指标走势</h3>
        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={data.series}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={dateLabel}
              tick={tick}
              axisLine={{ stroke: chart.axis }}
              tickLine={false}
            />
            <YAxis tick={tick} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={chartTooltipStyle}
              labelStyle={chartTooltipLabelStyle}
              labelFormatter={(l) => String(l)}
            />
            <Line
              type="monotone"
              dataKey="redness"
              name="泛红"
              stroke={chart.c3}
              strokeWidth={3}
              dot={{ r: 3, fill: chart.c3 }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="acne"
              name="痘痘"
              stroke={chart.c6}
              strokeWidth={3}
              strokeDasharray="6 4"
              dot={{ r: 3, fill: chart.c6 }}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>
      </InView>

      <InView>
      <Card className="p-5">
        <h3 className="text-[0.95rem] font-semibold mb-3">睡眠规律</h3>
        <ResponsiveContainer width="100%" height={150}>
          <ComposedChart data={data.series}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={dateLabel}
              tick={tick}
              axisLine={{ stroke: chart.axis }}
              tickLine={false}
            />
            <YAxis domain={[0, 12]} tick={tick} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTooltipLabelStyle} />
            <Area
              type="monotone"
              dataKey="sleep"
              name="睡眠"
              stroke={chart.c2}
              strokeWidth={2}
              fill={chart.c2}
              fillOpacity={0.25}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="sleep"
              name="睡眠"
              stroke={chart.c2}
              strokeWidth={2}
              dot={{ r: 3, fill: chart.c1 }}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>
      </InView>

      <InView>
      <Card className="p-5">
        <h3 className="text-[0.95rem] font-semibold mb-3">泛红程度分布</h3>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={data.distribution}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis
              dataKey="level"
              tick={{ fontSize: 12, fill: chart.tick }}
              axisLine={{ stroke: chart.axis }}
              tickLine={false}
            />
            <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTooltipLabelStyle} />
            <Bar dataKey="count" name="天数" radius={[8, 8, 0, 0]}>
              {data.distribution.map((entry) => (
                <Cell
                  key={entry.level}
                  fill={entry.level === "低" ? chart.c4 : entry.level === "中" ? chart.c5 : chart.c3}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>
      </InView>

      {hasMA && (
        <InView>
        <Card className="p-5">
          <h3 className="text-[0.95rem] font-semibold mb-3">趋势总览（3 点移动平均）</h3>
          <ResponsiveContainer width="100%" height={150}>
            <ComposedChart data={data.series}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={dateLabel}
                tick={tick}
                axisLine={{ stroke: chart.axis }}
                tickLine={false}
              />
              <YAxis domain={[0, 10]} tick={tick} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTooltipLabelStyle} />
              <Area
                type="monotone"
                dataKey="rednessMA"
                name="移动平均"
                stroke={chart.c3}
                strokeWidth={2}
                fill={chart.c3}
                fillOpacity={0.2}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="redness"
                name="当日泛红"
                stroke="transparent"
                dot={{ r: 3.5, fill: chart.c5 }}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
        </InView>
      )}
    </div>
  );
}
