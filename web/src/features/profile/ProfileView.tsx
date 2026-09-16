"use client";

import type { ArchiveEvent } from "@/types";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";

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
    <div className="mb-3">
      <div className="text-[0.85rem] font-semibold mb-1.5">{title}</div>
      {items.length === 0 ? (
        <div className="text-[0.85rem] text-[var(--lumina-text-tertiary)]">暂无记录</div>
      ) : (
        <div>
          {items.map((item, i) => (
            <span
              key={i}
              className="lumina-chip"
              style={{ background: `color-mix(in srgb, ${color} 10%, transparent)`, color }}
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProfileView() {
  const { data, error, loading } = useQuery("archive", () => api.getArchive());

  if (error) return <div className="text-sm text-[var(--lumina-red)]">档案加载失败：{error}</div>;
  if (loading && !data) return <div className="text-sm text-[var(--lumina-text-tertiary)]">加载档案中…</div>;
  if (!data) return null;

  const { archive, events } = data;
  const hasData = Object.keys(archive).length > 0 || events.length > 0;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">🧾 我的档案</h1>
      <p className="text-[var(--lumina-text-secondary)] mb-6 text-sm">
        由 AI 对话自动维护的跨会话记忆
      </p>

      {!hasData ? (
        <div className="lumina-card p-6 text-sm text-[var(--lumina-text-secondary)]">
          还没有档案数据。在对话页告诉我你的皮肤状况、过敏源、护肤目标，我会自动记住。
        </div>
      ) : (
        <>
          {/* Latest state + follow-up */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="lumina-card p-4">
              <div className="lumina-card-header">最新状态</div>
              <div className="mt-1.5 text-[0.95rem] leading-relaxed">
                {typeof archive.latest_state === "string" && archive.latest_state
                  ? archive.latest_state
                  : "暂无最新总结"}
              </div>
            </div>
            <div className="lumina-card p-4">
              <ChipSection
                title="待跟进"
                items={normalizeList(archive.follow_up)}
                color="var(--lumina-chip-orange)"
              />
            </div>
          </div>

          {/* Chip sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="lumina-card p-4">
              <ChipSection title="症状" items={normalizeList(archive.symptoms)} color="var(--lumina-chip-red)" />
              <ChipSection title="触发因素" items={normalizeList(archive.triggers)} color="var(--lumina-chip-magenta)" />
              <ChipSection title="风险备注" items={normalizeList(archive.risk_notes)} color="var(--lumina-chip-danger)" />
            </div>
            <div className="lumina-card p-4">
              <ChipSection title="目标" items={normalizeList(archive.goals)} color="var(--lumina-chip-blue)" />
              <ChipSection title="偏好" items={normalizeList(archive.preferences)} color="var(--lumina-chip-green)" />
              <ChipSection title="护肤流程" items={normalizeList(archive.routines)} color="var(--lumina-chip-purple)" />
              <ChipSection title="在用产品" items={normalizeList(archive.products)} color="var(--lumina-chip-teal)" />
            </div>
          </div>

          {/* Events */}
          <div className="mt-6">
            <div className="lumina-card-header mb-2">最近的档案更新</div>
            {events.length === 0 ? (
              <div className="text-sm text-[var(--lumina-text-tertiary)]">还没有更新记录。</div>
            ) : (
              <div className="space-y-2">
                {events.map((event: ArchiveEvent, i: number) => {
                  const preview = Object.entries(event.key_points_obj)
                    .filter(([, v]) => v)
                    .map(([k]) => k)
                    .join(", ")
                    .slice(0, 120);
                  return (
                    <div key={i} className="lumina-card px-4 py-3">
                      <div className="text-xs text-[var(--lumina-text-tertiary)]">
                        {event.created_at} · {event.source}
                      </div>
                      <div className="text-sm mt-0.5">{preview || "档案更新"}</div>
                    </div>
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
