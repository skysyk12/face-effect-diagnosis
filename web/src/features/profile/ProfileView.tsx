"use client";

import type { ArchiveEvent } from "@/types";
import { CircleUserRound } from "lucide-react";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { Pressable, StaggerItem } from "@/lib/motion";
import MemorySection from "./MemorySection";

/** Archive values are loosely-typed JSON (merged history); normalize here. */
function normalizeList(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string") {
    const txt = value.trim();
    if (!txt) return [];
    try {
      const parsed = JSON.parse(txt);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v).trim()).filter(Boolean);
    } catch {
      /* plain string */
    }
    return [txt];
  }
  return [String(value).trim()];
}

function ChipSection({ title, items, color }: { title: string; items: string[]; color: string }) {
  return (
    <section aria-label={title} className="mb-3 last:mb-0">
      <div className="mb-1.5 text-[0.85rem] font-semibold">{title}</div>
      {items.length === 0 ? (
        <div className="text-[0.85rem] text-ink-3">暂无记录</div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <StaggerItem key={i} index={i} cap={15} gap={0.04}>
              <Pressable hoverScale={1.06}>
                <Chip color={color}>{item}</Chip>
              </Pressable>
            </StaggerItem>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ProfileView() {
  const { data, error, loading } = useQuery(keys.archive, () => api.getArchive());

  if (error) return <ErrorBanner message={errorMessage(error, "档案加载失败")} />;
  if (loading && !data) return <div className="text-sm text-ink-3">加载档案中…</div>;
  if (!data) return null;

  const { archive, events } = data;
  const hasData = Object.keys(archive).length > 0 || events.length > 0;

  return (
    <div>
      <PageHeader title="我的" subtitle="由 AI 对话自动维护的跨会话记忆" />

      {!hasData ? (
        <>
          <EmptyState
            icon={<CircleUserRound size={40} />}
            title="还没有档案数据"
            description="在对话页告诉我你的皮肤状况、过敏源、护肤目标，我会自动记住"
          />
          {/* 长期记忆：档案为空也渲染（与 archive 相互独立） */}
          <MemorySection />
        </>
      ) : (
        <>
          {/* Latest state + follow-up */}
          <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-4">
              <CardHeader>最新状态</CardHeader>
              <div className="mt-1.5 text-[0.95rem] leading-relaxed">
                {typeof archive.latest_state === "string" && archive.latest_state
                  ? archive.latest_state
                  : "暂无最新总结"}
              </div>
            </Card>
            <Card className="p-4">
              <ChipSection title="待跟进" items={normalizeList(archive.follow_up)} color="orange" />
            </Card>
          </div>

          {/* Chip sections */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-4">
              <ChipSection title="症状" items={normalizeList(archive.symptoms)} color="red" />
              <ChipSection title="触发因素" items={normalizeList(archive.triggers)} color="magenta" />
              <ChipSection title="风险备注" items={normalizeList(archive.risk_notes)} color="danger" />
            </Card>
            <Card className="p-4">
              <ChipSection title="目标" items={normalizeList(archive.goals)} color="blue" />
              <ChipSection title="偏好" items={normalizeList(archive.preferences)} color="green" />
              <ChipSection title="护肤流程" items={normalizeList(archive.routines)} color="purple" />
              <ChipSection title="在用产品" items={normalizeList(archive.products)} color="teal" />
            </Card>
          </div>

          {/* 长期记忆：chip 网格之后、事件列表之前 */}
          <MemorySection />

          {/* Events */}
          <div className="mt-6">
            <CardHeader className="mb-2">最近的档案更新</CardHeader>
            {events.length === 0 ? (
              <div className="text-sm text-ink-3">还没有更新记录。</div>
            ) : (
              <div className="space-y-2">
                {events.map((event: ArchiveEvent, i: number) => {
                  const preview = Object.entries(event.key_points_obj)
                    .filter(([, v]) => v)
                    .map(([k]) => k)
                    .join(", ")
                    .slice(0, 120);
                  return (
                    <Card key={i} className="px-4 py-3">
                      <div className="text-xs text-ink-3">
                        {event.created_at} · {event.source}
                      </div>
                      <div className="mt-0.5 text-sm">{preview || "档案更新"}</div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
