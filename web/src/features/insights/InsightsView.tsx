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
import { FadeUp } from "@/lib/motion";
import TrendCharts from "./TrendCharts";
import CorrelationCharts from "./CorrelationCharts";
import CalendarHeatmap from "./CalendarHeatmap";
import PhotosView from "./photos/PhotosView";
import WeeklyReportCard from "./WeeklyReportCard";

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

/** 滚动数字格式化：最多 2 位小数并去尾零（与改动前的原始显示一致） */
const fmt1 = (v: number) => String(Math.round(v * 100) / 100);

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

      {/* AI 周报卡（Phase 10，顶部固定） */}
      <WeeklyReportCard />

      {tab === "photos" ? (
        <FadeUp key="photos">
          <PhotosView />
        </FadeUp>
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
      {/* summary stat cards（number → CountUp 滚动） */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="平均泛红"
          value={summary.avgRedness ?? "—"}
          format={fmt1}
          suffix={summary.avgRedness !== null ? " / 10" : undefined}
          subtitle={<TrendArrow trend={summary.rednessTrend} />}
        />
        <StatCard
          label="平均痘痘"
          value={summary.avgAcne ?? "—"}
          format={fmt1}
          suffix={summary.avgAcne !== null ? " 颗" : undefined}
          subtitle={<TrendArrow trend={summary.acneTrend} />}
        />
        <StatCard
          label="平均睡眠"
          value={summary.avgSleep ?? "—"}
          format={fmt1}
          suffix={summary.avgSleep !== null ? " 小时/晚" : undefined}
        />
        <StatCard label="记录条数" value={summary.totalEntries} />
      </div>

      {/* tab 内容切换时 FadeUp 过渡 */}
      {tab === "trends" && (
        <FadeUp key="trends">
          <TrendCharts data={data} />
        </FadeUp>
      )}
      {tab === "correlations" && (
        <FadeUp key="correlations">
          <CorrelationCharts data={data} />
        </FadeUp>
      )}
      {tab === "calendar" && (
        <FadeUp key="calendar">
          <CalendarHeatmap calendar={data.calendar} />
        </FadeUp>
      )}
    </div>
  );
}
