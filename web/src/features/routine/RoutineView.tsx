"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { StatCard } from "@/components/ui/stat-card";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import RoutineEditor from "./RoutineEditor";
import AiSuggestions from "./AiSuggestions";
import ProductsView from "./products/ProductsView";

const TABS = [
  { key: "morning", label: "早安流程" },
  { key: "evening", label: "晚安流程" },
  { key: "products", label: "产品库" },
  { key: "ai", label: "AI 建议" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function isTabKey(v: string | null): v is TabKey {
  return TABS.some((t) => t.key === v);
}

function defaultTab(): TabKey {
  return new Date().getHours() < 12 ? "morning" : "evening";
}

export default function RoutineView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tabParam = searchParams.get("tab");
  const tab: TabKey = isTabKey(tabParam) ? tabParam : defaultTab();
  const setTab = (t: TabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", t);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const { data, error, loading } = useQuery(keys.routine, () => api.getRoutine());
  const { data: productsData } = useQuery(keys.products, () => api.listProducts());

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "早上好 ☀️" : hour < 18 ? "下午好 🌤️" : "晚上好 🌙";

  return (
    <div>
      <PageHeader title="护肤流程" subtitle={`${greeting} · 坚持每日流程，皮肤会感谢你`} />

      {/* tabs（URL 受控，可刷新可分享） */}
      <Tabs
        className="mb-5"
        options={TABS.map((t) => ({ value: t.key, label: t.label }))}
        value={tab}
        onChange={setTab}
      />

      {tab === "products" ? (
        <ProductsView />
      ) : (
        <>
          {error && <ErrorBanner className="mb-4" message={errorMessage(error, "流程加载失败")} />}
          {loading && !data ? (
            <div className="text-sm text-ink-3">加载流程中…</div>
          ) : data ? (
            <div>
              {/* streak cards */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                {(["morning", "evening"] as const).map((type) => (
                  <StatCard
                    key={type}
                    label={type === "morning" ? "🌅 早安打卡" : "🌃 晚安打卡"}
                    value={
                      <>
                        {data.streaks[type]}
                        <span className="text-base font-normal"> 天连续</span>
                      </>
                    }
                    subtitle={data.todayCompleted[type] ? "今日已完成 ✅" : "今日还未打卡"}
                  />
                ))}
              </div>

              {tab === "ai" ? (
                <AiSuggestions />
              ) : (
                <RoutineEditor
                  routineType={tab}
                  steps={data[tab]}
                  todayCompleted={data.todayCompleted[tab]}
                  activeProducts={(productsData?.products ?? []).filter((p) => p.is_active)}
                />
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
