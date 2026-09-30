"use client";

import type { PhotoEntry } from "@/types";
import { Dialog } from "@/components/ui/dialog";
import { Chip } from "@/components/ui/chip";
import { formatDateLong, imageUrl, sideLabel } from "./utils";

/** 灯箱：点开看大图 + 元信息（原生 dialog，Esc/遮罩关闭）。 */
export function PhotoLightbox({
  photo,
  onClose,
}: {
  photo: PhotoEntry | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={photo !== null}
      onClose={onClose}
      className="w-[min(40rem,calc(100vw-2rem))]"
    >
      {photo && (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl(photo)}
            alt={`${sideLabel(photo.side)} ${photo.date}`}
            className="max-h-[65vh] w-full rounded-xl bg-surface-2 object-contain"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{formatDateLong(photo.date)}</span>
            <span className="text-sm text-ink-3">{sideLabel(photo.side)}</span>
            <Chip color="red" className="ml-auto px-2 py-0.5 text-[0.7rem]">
              红 {photo.redness}
            </Chip>
            <Chip color="purple" className="px-2 py-0.5 text-[0.7rem]">
              痘 {photo.acne}
            </Chip>
          </div>
        </div>
      )}
    </Dialog>
  );
}
