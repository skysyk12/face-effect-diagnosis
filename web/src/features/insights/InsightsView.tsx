"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { InsightsPayload } from "@/types";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import TrendCharts from "./TrendCharts";
import CorrelationCharts from "./CorrelationCharts";
import CalendarHeatmap from "./CalendarHeatmap";
import TimelineGallery from "@/features/timeline/TimelineGallery";

const RANGES = [7, 30, 90, 365] as const;
const TABS = [
  { key: "trends", label: "趋势" },
  { key: "correlations", label: "相关性" },
  { key: "calendar", label: "日历" },
  { key: "photos", label: "照片" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function isTabKey(v: string | null): v is TabKey {
  return TABS.some((t) => t.key === v);
}

function TrendArrow({ trend, invert = false }: { trend: { delta: number; direction: string } | null; invert?: boolean }) {
  if (!trend) return null;
  // for redness/acne, down is good (invert=false → down=green)
  const good = invert ? trend.direction === "up" : trend.direction === "down";
  const color = trend.direction === "flat" ? "var(--lumina-text-tertiary)" : good ? "var(--lumina-green)" : "var(--lumina-red)";
  const arrow = trend.direction === "up" ? "↑" : trend.direction === "down" ? "↓" : "→";
  return (
    <span className="text-[0.8rem] font-medium" style={{ color }}>
      {arrow} {trend.delta > 0 ? "+" : ""}
      {trend.delta}
    </span>
  );
}

export default function InsightsView() {
  const [days, setDays] = useState<number>(30);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tabParam = searchParams.get("tab");
  const tab: TabKey = isTabKey(tabParam) ? tabParam : "trends";
  const setTab = (t: TabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", t);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const { data, error, loading } = useQuery(`insights:${days}`, () => api.getInsights(days));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold mb-1">数据洞察</h1>
          <p className="text-sm text-[var(--lumina-text-tertiary)]">了解你的皮肤健康趋势</p>
        </div>
        {tab !== "photos" && (
          <div className="flex gap-2">
            {RANGES.map((r) => (
              <button
                key={r}
                onClick={() => setDays(r)}
                className="px-3 py-1.5 rounded-full text-[0.85rem] font-medium transition-colors"
                style={{
                  background: days === r ? "var(--lumina-blue)" : "var(--lumina-blue-soft)",
                  color: days === r ? "#fff" : "var(--lumina-blue)",
                }}
              >
                {r === 365 ? "全部" : `${r} 天`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* tabs（URL 受控；photos 为时间线并入，阶段 5 拆分重构） */}
      <div className="flex flex-wrap gap-2 mb-5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="px-4 py-1.5 rounded-full text-[0.85rem] font-medium transition-colors"
            style={{
              background: tab === t.key ? "var(--lumina-blue)" : "var(--lumina-blue-soft)",
              color: tab === t.key ? "#fff" : "var(--lumina-blue)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "photos" ? (
        <TimelineGallery />
      ) : (
        <>
          {error && <div className="text-sm text-[var(--lumina-red)]">加载失败：{error}</div>}
          {loading && !data && (
            <div className="text-sm text-[var(--lumina-text-tertiary)]">加载洞察中…</div>
          )}
          {data && <InsightsBody data={data} tab={tab} />}
        </>
      )}
    </div>
  );
}

function InsightsBody({ data, tab }: { data: InsightsPayload; tab: TabKey }) {
  const { summary } = data;

  if (summary.totalEntries === 0) {
    return (
      <div className="lumina-card" style={{ textAlign: "center", padding: "3rem 1rem" }}>
        <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>📊</div>
        <h3 className="text-lg font-semibold mb-1">还没有记录</h3>
        <p className="text-sm text-[var(--lumina-text-tertiary)]">
          开始记录皮肤状态后即可查看洞察
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* summary stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="lumina-card">
          <div className="lumina-card-header">平均泛红</div>
          <div className="lumina-card-value">
            {summary.avgRedness ?? "—"}
            {summary.avgRedness !== null && <span className="text-base font-normal"> / 10</span>}
          </div>
          <TrendArrow trend={summary.rednessTrend} />
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">平均痘痘</div>
          <div className="lumina-card-value">
            {summary.avgAcne ?? "—"}
            {summary.avgAcne !== null && <span className="text-base font-normal"> 颗</span>}
          </div>
          <TrendArrow trend={summary.acneTrend} />
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">平均睡眠</div>
          <div className="lumina-card-value">
            {summary.avgSleep ?? "—"}
            {summary.avgSleep !== null && <span className="text-base font-normal"> 小时/晚</span>}
          </div>
        </div>
        <div className="lumina-card">
          <div className="lumina-card-header">记录条数</div>
          <div className="lumina-card-value">{summary.totalEntries}</div>
        </div>
      </div>

      {tab === "trends" && <TrendCharts data={data} />}
      {tab === "correlations" && <CorrelationCharts data={data} />}
      {tab === "calendar" && <CalendarHeatmap calendar={data.calendar} />}
    </div>
  );
}
