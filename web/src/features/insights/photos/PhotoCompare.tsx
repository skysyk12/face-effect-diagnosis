"use client";

import { useMemo, useState } from "react";
import type { PhotoEntry } from "@/types";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { daysBetween, formatDateLong, imageUrl, sideLabel } from "./utils";

/** 对比模式：选两个日期（+当日第几张），输出泛红/痘痘变化摘要。 */
export function PhotoCompare({ photos }: { photos: PhotoEntry[] }) {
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
      <Card className="p-6 text-sm text-ink-2">
        对比需要至少两个不同日期的照片。
      </Card>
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
      <h3 className="mb-1 font-semibold">进展对比</h3>
      <p className="mb-6 text-sm text-ink-2">选择两个日期对比皮肤变化</p>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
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
            <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-ink-3">
              {col.label}
            </div>
            <Select
              className="mb-2 w-full"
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
            </Select>
            {col.list.length > 1 && (
              <Select
                className="mb-3 w-full"
                value={Math.min(col.idx, col.list.length - 1)}
                onChange={(e) => col.setIdx(Number(e.target.value))}
              >
                {col.list.map((p, i) => (
                  <option key={p.id ?? `${p.path}-${i}`} value={i}>
                    {sideLabel(p.side)}
                  </option>
                ))}
              </Select>
            )}
            {col.photo && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl(col.photo)}
                  alt={`${col.label} ${sideLabel(col.photo.side)}`}
                  className="aspect-square w-full rounded-2xl bg-surface-2 object-cover"
                />
                <div className="mt-3 flex gap-4">
                  <Card className="flex-1 py-3 text-center">
                    <div className="text-xs text-ink-3">泛红</div>
                    <div className="text-2xl font-semibold">{col.photo.redness}</div>
                  </Card>
                  <Card className="flex-1 py-3 text-center">
                    <div className="text-xs text-ink-3">痘痘</div>
                    <div className="text-2xl font-semibold">{col.photo.acne}</div>
                  </Card>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {before && after && (
        <Card className="mt-8 py-8 text-center">
          <h3 className="mb-1 mt-0 font-semibold">变化摘要</h3>
          <p className="text-sm text-ink-2">间隔 {gapDays} 天</p>
          <div className="mt-6 flex justify-center gap-12">
            <DiffValue label="泛红变化" diff={rednessDiff} />
            <DiffValue label="痘痘变化" diff={acneDiff} />
          </div>
        </Card>
      )}
    </div>
  );
}

function DiffValue({ label, diff }: { label: string; diff: number }) {
  return (
    <div>
      <div className="text-sm text-ink-3">{label}</div>
      <div
        className="text-4xl font-semibold"
        style={{
          color:
            diff > 0 ? "var(--danger)" : diff < 0 ? "var(--success)" : "var(--ink-2)",
        }}
      >
        {diff > 0 ? "+" : ""}
        {diff}
      </div>
    </div>
  );
}
