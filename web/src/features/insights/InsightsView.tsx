"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChartNoAxesCombined } from "lucide-react";
import type { InsightsPayload } from "@/types";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import TrendCharts from "./TrendCharts";
import CorrelationCharts from "./CorrelationCharts";
import CalendarHeatmap from "./CalendarHeatmap";
import PhotosView from "./photos/PhotosView";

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
  const color = trend.direction === "flat" ? "var(--ink-3)" : good ? "var(--success)" : "var(--danger)";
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
  const { data, error, loading } = useQuery(keys.insights(days), () => api.getInsights(days));

  return (
    <div>
      <PageHeader
        title="数据洞察"
        subtitle="了解你的皮肤健康趋势"
        actions={
          tab !== "photos" ? (
            <Tabs
              options={RANGES.map((r) => ({
                value: String(r),
                label: r === 365 ? "全部" : `${r} 天`,
              }))}
              value={String(days)}
              onChange={(v) => setDays(Number(v))}
            />
          ) : undefined
        }
      />

      {/* tabs（URL 受控，可刷新可分享） */}
      <Tabs
        className="mb-5"
        options={TABS.map((t) => ({ value: t.key, label: t.label }))}
        value={tab}
        onChange={setTab}
      />

      {tab === "photos" ? (
        <PhotosView />
      ) : (
        <>
          {error && <ErrorBanner message={errorMessage(error, "洞察加载失败")} />}
          {loading && !data && <div className="text-sm text-ink-3">加载洞察中…</div>}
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
      <EmptyState
        icon={<ChartNoAxesCombined size={40} />}
        title="还没有记录"
        description="开始记录皮肤状态后即可查看洞察"
      />
    );
  }

  return (
    <div>
      {/* summary stat cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="平均泛红"
          value={
            <>
              {summary.avgRedness ?? "—"}
              {summary.avgRedness !== null && <span className="text-base font-normal"> / 10</span>}
            </>
          }
          subtitle={<TrendArrow trend={summary.rednessTrend} />}
        />
        <StatCard
          label="平均痘痘"
          value={
            <>
              {summary.avgAcne ?? "—"}
              {summary.avgAcne !== null && <span className="text-base font-normal"> 颗</span>}
            </>
          }
          subtitle={<TrendArrow trend={summary.acneTrend} />}
        />
        <StatCard
          label="平均睡眠"
          value={
            <>
              {summary.avgSleep ?? "—"}
              {summary.avgSleep !== null && <span className="text-base font-normal"> 小时/晚</span>}
            </>
          }
        />
        <StatCard label="记录条数" value={summary.totalEntries} />
      </div>

      {tab === "trends" && <TrendCharts data={data} />}
      {tab === "correlations" && <CorrelationCharts data={data} />}
      {tab === "calendar" && <CalendarHeatmap calendar={data.calendar} />}
    </div>
  );
}
