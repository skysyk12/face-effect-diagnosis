"use client";

import type { PhotoEntry } from "@/types";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Pressable } from "@/lib/motion";
import { formatDateShort, imageUrl, sideLabel } from "./utils";

/** 网格/时间线共用的照片卡；onOpen 打开灯箱（hover 浮起阴影 + 按压弹簧）。 */
export function PhotoCard({ photo, onOpen }: { photo: PhotoEntry; onOpen?: (p: PhotoEntry) => void }) {
  const body = (
    <>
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
          {photo.redness === null && photo.acne === null ? (
            <span className="text-[0.7rem] text-ink-3">未分析</span>
          ) : (
            <>
              <Chip color="red" className="px-2 py-0.5 text-[0.7rem]">
                红 {photo.redness ?? "—"}
              </Chip>
              <Chip color="purple" className="px-2 py-0.5 text-[0.7rem]">
                痘 {photo.acne ?? "—"}
              </Chip>
            </>
          )}
        </div>
      </div>
    </>
  );

  if (!onOpen) {
    return <Card className="p-3">{body}</Card>;
  }
  return (
    <Pressable onClick={() => onOpen(photo)}>
      <Card hoverable className="cursor-pointer p-3">
        {body}
      </Card>
    </Pressable>
  );
}
