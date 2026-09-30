"use client";

import type { PhotoEntry } from "@/types";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { formatDateShort, imageUrl, sideLabel } from "./utils";

/** 网格/时间线共用的照片卡；onOpen 打开灯箱。 */
export function PhotoCard({ photo, onOpen }: { photo: PhotoEntry; onOpen?: (p: PhotoEntry) => void }) {
  return (
    <Card
      className={
        onOpen
          ? "cursor-pointer p-3 transition-shadow hover:shadow-[var(--glow-soft)]"
          : "p-3"
      }
      onClick={onOpen ? () => onOpen(photo) : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl(photo)}
        alt={`${sideLabel(photo.side)} ${photo.date}`}
        className="aspect-square w-full rounded-xl bg-surface-2 object-cover"
        loading="lazy"
      />
      <div className="mt-2">
        <div className="text-sm font-medium">{formatDateShort(photo.date)}</div>
        <div className="text-xs text-ink-3">{sideLabel(photo.side)}</div>
        <div className="mt-1.5 flex gap-1.5">
          <Chip color="red" className="px-2 py-0.5 text-[0.7rem]">
            红 {photo.redness}
          </Chip>
          <Chip color="purple" className="px-2 py-0.5 text-[0.7rem]">
            痘 {photo.acne}
          </Chip>
        </div>
      </div>
    </Card>
  );
}
