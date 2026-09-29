"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import RoutineEditor from "./RoutineEditor";
import AiSuggestions from "./AiSuggestions";
import ProductsView from "@/features/products/ProductsView";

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
  const { data, error, loading } = useQuery("routine", () => api.getRoutine());
  const { data: productsData } = useQuery("products", () => api.listProducts());

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "早上好 ☀️" : hour < 18 ? "下午好 🌤️" : "晚上好 🌙";

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold mb-1">护肤流程</h1>
        <p className="text-sm text-[var(--lumina-text-tertiary)]">
          {greeting} · 坚持每日流程，皮肤会感谢你
        </p>
      </div>

      {/* tabs（URL 受控；products 为产品页并入，阶段 6 整合重构） */}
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

      {tab === "products" ? (
        <ProductsView />
      ) : (
        <>
          {error && <div className="text-sm text-[var(--lumina-red)] mb-4">加载失败：{error}</div>}
          {loading && !data ? (
            <div className="text-sm text-[var(--lumina-text-tertiary)]">加载流程中…</div>
          ) : data ? (
            <div>
              {/* streak cards */}
              <div className="grid grid-cols-2 gap-4 mb-6">
                {(["morning", "evening"] as const).map((type) => (
                  <div key={type} className="lumina-card" style={{ padding: "1.1rem" }}>
                    <div className="lumina-card-header">
                      {type === "morning" ? "🌅 早安打卡" : "🌃 晚安打卡"}
                    </div>
                    <div className="lumina-card-value">
                      {data.streaks[type]}
                      <span className="text-base font-normal"> 天连续</span>
                    </div>
                    <div className="text-[0.78rem] text-[var(--lumina-text-tertiary)]">
                      {data.todayCompleted[type] ? "今日已完成 ✅" : "今日还未打卡"}
                    </div>
                  </div>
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
