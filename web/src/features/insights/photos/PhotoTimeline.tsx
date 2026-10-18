"use client";

import type { PhotoEntry } from "@/types";
import { Card } from "@/components/ui/card";
import { formatDateLong, imageUrl, sideLabel } from "./utils";
import type { PhotoGroup } from "./usePhotos";

/** 时间线模式：按日期分组的横向滚动卡片。 */
export function PhotoTimeline({
  grouped,
  onOpen,
}: {
  grouped: PhotoGroup[];
  onOpen: (p: PhotoEntry) => void;
}) {
  return (
    <>
      <p className="mb-4 text-sm text-ink-2">横向滚动浏览你的记录 →</p>
      <div className="flex snap-x gap-6 overflow-x-auto px-1 pb-4">
        {grouped.map((group) => (
          <Card key={group.date} className="w-[280px] shrink-0 snap-start p-4">
            <div className="mb-3 text-[17px] font-semibold">{formatDateLong(group.date)}</div>
            <div className="space-y-3">
              {group.items.map((photo, i) => (
                <button
                  key={photo.id ?? `${photo.path}-${i}`}
                  className="block w-full cursor-pointer"
                  onClick={() => onOpen(photo)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl(photo)}
                    alt={`${sideLabel(photo.side)} ${photo.date}`}
                    className="aspect-square w-full rounded-xl bg-surface-2 object-cover"
                    loading="lazy"
                  />
                  <div className="mt-1 text-center text-xs text-ink-3">
                    {sideLabel(photo.side)}
                    {photo.redness === null && photo.acne === null
                      ? " · 未分析"
                      : ` · 红 ${photo.redness ?? "—"} 痘 ${photo.acne ?? "—"}`}
                  </div>
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
