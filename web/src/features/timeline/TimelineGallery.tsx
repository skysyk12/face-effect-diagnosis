"use client";

import { useMemo, useState } from "react";
import type { PhotoEntry } from "@/types";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";

type ViewMode = "Grid" | "Timeline" | "Compare";

const RANGES = [
  { label: "最近 7 天", days: 7 },
  { label: "最近 30 天", days: 30 },
  { label: "最近 90 天", days: 90 },
  { label: "全部", days: 365 },
];

const SIDE_LABELS: Record<string, string> = {
  left: "左脸",
  right: "右脸",
  unknown: "未标注",
};

function sideLabel(side: string): string {
  return SIDE_LABELS[side] ?? side;
}

function imageUrl(photo: PhotoEntry): string {
  return `/api/images?id=${photo.id}`;
}

function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("zh-CN", {
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatDateLong(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function PhotoCard({ photo }: { photo: PhotoEntry }) {
  return (
    <div className="lumina-card p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl(photo)}
        alt={`${sideLabel(photo.side)} ${photo.date}`}
        className="w-full rounded-xl object-cover aspect-square bg-[var(--lumina-bg)]"
        loading="lazy"
      />
      <div className="mt-2">
        <div className="font-medium text-sm">{formatDateShort(photo.date)}</div>
        <div className="text-xs text-[var(--lumina-text-tertiary)]">{sideLabel(photo.side)}</div>
        <div className="flex gap-2 mt-1">
          <span className="text-[0.7rem] bg-[var(--lumina-red-soft-chip)] px-2 py-0.5 rounded-full">
            红: {photo.redness}
          </span>
          <span className="text-[0.7rem] bg-[var(--lumina-purple-soft-chip)] px-2 py-0.5 rounded-full">
            痘: {photo.acne}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function TimelineGallery() {
  const [days, setDays] = useState(30);
  const [viewMode, setViewMode] = useState<ViewMode>("Grid");
  const { data, loading, error } = useQuery("logs", () => api.getLogs(days));
  const photos = data?.photos;

  const grouped = useMemo(() => {
    if (!photos) return [] as { date: string; items: PhotoEntry[] }[];
    const map = new Map<string, PhotoEntry[]>();
    for (const p of photos) {
      const list = map.get(p.date) ?? [];
      list.push(p);
      map.set(p.date, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, items]) => ({ date, items }));
  }, [photos]);

  if (loading && !photos) return <div className="text-sm text-[var(--lumina-text-tertiary)]">加载照片中…</div>;
  if (error) return <div className="text-sm text-[var(--lumina-red)]">加载失败：{error}</div>;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-1">📸 照片时间线</h1>
      <p className="text-[var(--lumina-text-secondary)] mb-6 text-sm">
        追踪皮肤状态的变化轨迹（照片与数据由 AI 对话自动记录）
      </p>

      {/* Filters */}
      <div className="flex gap-3 mb-6 flex-wrap items-center">
        <select
          className="lumina-input px-3 text-sm"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {RANGES.map((r) => (
            <option key={r.days} value={r.days}>
              {r.label}
            </option>
          ))}
        </select>
        <div className="flex bg-black/[0.06] rounded-full p-1">
          {(["Grid", "Timeline", "Compare"] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-4 h-8 rounded-full text-[13px] font-medium transition-all ${
                viewMode === mode
                  ? "bg-white text-[var(--lumina-text)] font-semibold shadow-sm"
                  : "text-[var(--lumina-text-tertiary)]"
              }`}
            >
              {mode === "Grid" ? "网格" : mode === "Timeline" ? "时间线" : "对比"}
            </button>
          ))}
        </div>
      </div>

      {!photos || photos.length === 0 ? (
        <div className="lumina-card text-center py-12">
          <div className="text-5xl mb-4">📷</div>
          <h3 className="text-lg font-semibold mb-1">还没有照片</h3>
          <p className="text-[var(--lumina-text-secondary)] text-sm">
            回到对话页上传照片，AI 会自动记录与分析
          </p>
        </div>
      ) : viewMode === "Grid" ? (
        <>
          <p className="text-[var(--lumina-text-secondary)] mb-4 text-sm">
            共 {photos.length} 张照片
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {photos.map((photo, i) => (
              <PhotoCard key={photo.id ?? `${photo.path}-${i}`} photo={photo} />
            ))}
          </div>
        </>
      ) : viewMode === "Timeline" ? (
        <>
          <p className="text-[var(--lumina-text-secondary)] mb-4 text-sm">
            横向滚动浏览你的记录 →
          </p>
          <div className="flex gap-6 overflow-x-auto pb-4 px-1 snap-x">
            {grouped.map((group) => (
              <div
                key={group.date}
                className="lumina-card p-4 shrink-0 w-[280px] snap-start"
              >
                <div className="text-[17px] font-semibold mb-3">
                  {formatDateLong(group.date)}
                </div>
                <div className="space-y-3">
                  {group.items.map((photo, i) => (
                    <div key={photo.id ?? `${photo.path}-${i}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl(photo)}
                        alt={`${sideLabel(photo.side)} ${photo.date}`}
                        className="w-full rounded-xl object-cover aspect-square bg-[var(--lumina-bg)]"
                        loading="lazy"
                      />
                      <div className="text-xs text-[var(--lumina-text-tertiary)] mt-1 text-center">
                        {sideLabel(photo.side)} · 红:{photo.redness} 痘:{photo.acne}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <CompareView photos={photos} />
      )}
    </div>
  );
}

function CompareView({ photos }: { photos: PhotoEntry[] }) {
  const uniqueDates = useMemo(
    () => Array.from(new Set(photos.map((p) => p.date))).sort().reverse(),
    [photos],
  );

  const [beforeDate, setBeforeDate] = useState<string>("");
  const [beforeIdx, setBeforeIdx] = useState(0);
  const [afterDate, setAfterDate] = useState<string>("");
  const [afterIdx, setAfterIdx] = useState(0);

  const initialized = uniqueDates.length >= 2;
  const effectiveBefore = beforeDate || uniqueDates[1] || "";
  const effectiveAfter = afterDate || uniqueDates[0] || "";

  if (!initialized) {
    return (
      <div className="lumina-card p-6 text-sm text-[var(--lumina-text-secondary)]">
        对比需要至少两个不同日期的照片。
      </div>
    );
  }

  const beforePhotos = photos.filter((p) => p.date === effectiveBefore);
  const afterPhotos = photos.filter((p) => p.date === effectiveAfter);
  const before = beforePhotos[Math.min(beforeIdx, beforePhotos.length - 1)];
  const after = afterPhotos[Math.min(afterIdx, afterPhotos.length - 1)];

  const rednessDiff = before && after ? after.redness - before.redness : 0;
  const acneDiff = before && after ? after.acne - before.acne : 0;
  const gapDays =
    effectiveBefore && effectiveAfter
      ? Math.abs(daysBetween(effectiveBefore, effectiveAfter))
      : 0;

  return (
    <div>
      <h3 className="font-semibold mb-1">进展对比</h3>
      <p className="text-[var(--lumina-text-secondary)] mb-6 text-sm">
        选择两个日期对比皮肤变化
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          {
            label: "之前",
            date: effectiveBefore,
            setDate: setBeforeDate,
            idx: beforeIdx,
            setIdx: setBeforeIdx,
            list: beforePhotos,
            photo: before,
          },
          {
            label: "之后",
            date: effectiveAfter,
            setDate: setAfterDate,
            idx: afterIdx,
            setIdx: setAfterIdx,
            list: afterPhotos,
            photo: after,
          },
        ].map((col) => (
          <div key={col.label}>
            <div className="lumina-card-header mb-2">{col.label}</div>
            <select
              className="lumina-input w-full px-3 text-sm mb-2"
              value={col.date}
              onChange={(e) => {
                col.setDate(e.target.value);
                col.setIdx(0);
              }}
            >
              {uniqueDates.map((d) => (
                <option key={d} value={d}>
                  {formatDateLong(d)}
                </option>
              ))}
            </select>
            {col.list.length > 1 && (
              <select
                className="lumina-input w-full px-3 text-sm mb-3"
                value={Math.min(col.idx, col.list.length - 1)}
                onChange={(e) => col.setIdx(Number(e.target.value))}
              >
                {col.list.map((p, i) => (
                  <option key={p.id ?? `${p.path}-${i}`} value={i}>
                    {sideLabel(p.side)}
                  </option>
                ))}
              </select>
            )}
            {col.photo && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl(col.photo)}
                  alt={`${col.label} ${sideLabel(col.photo.side)}`}
                  className="w-full rounded-2xl object-cover aspect-square bg-[var(--lumina-bg)]"
                />
                <div className="flex gap-4 mt-3">
                  <div className="lumina-card flex-1 py-3 text-center">
                    <div className="text-xs text-[var(--lumina-text-tertiary)]">泛红</div>
                    <div className="text-2xl font-semibold">{col.photo.redness}</div>
                  </div>
                  <div className="lumina-card flex-1 py-3 text-center">
                    <div className="text-xs text-[var(--lumina-text-tertiary)]">痘痘</div>
                    <div className="text-2xl font-semibold">{col.photo.acne}</div>
                  </div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {before && after && (
        <div className="lumina-card text-center py-8 mt-8">
          <h3 className="font-semibold mt-0 mb-1">变化摘要</h3>
          <p className="text-[var(--lumina-text-secondary)] text-sm">间隔 {gapDays} 天</p>
          <div className="flex justify-center gap-12 mt-6">
            <div>
              <div className="text-sm text-[var(--lumina-text-tertiary)]">泛红变化</div>
              <div
                className="text-4xl font-semibold"
                style={{
                  color:
                    rednessDiff > 0
                      ? "var(--lumina-red)"
                      : rednessDiff < 0
                        ? "var(--lumina-green)"
                        : "var(--lumina-text-secondary)",
                }}
              >
                {rednessDiff > 0 ? "+" : ""}
                {rednessDiff}
              </div>
            </div>
            <div>
              <div className="text-sm text-[var(--lumina-text-tertiary)]">痘痘变化</div>
              <div
                className="text-4xl font-semibold"
                style={{
                  color:
                    acneDiff > 0
                      ? "var(--lumina-red)"
                      : acneDiff < 0
                        ? "var(--lumina-green)"
                        : "var(--lumina-text-secondary)",
                }}
              >
                {acneDiff > 0 ? "+" : ""}
                {acneDiff}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
