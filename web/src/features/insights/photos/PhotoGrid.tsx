"use client";

import type { PhotoEntry } from "@/types";
import { StaggerItem } from "@/lib/motion";
import { PhotoCard } from "./PhotoCard";

/** 网格模式：全部照片平铺。 */
export function PhotoGrid({
  photos,
  onOpen,
}: {
  photos: PhotoEntry[];
  onOpen: (p: PhotoEntry) => void;
}) {
  return (
    <>
      <p className="mb-4 text-sm text-ink-2">共 {photos.length} 张照片</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo, i) => (
          <StaggerItem key={photo.id ?? `${photo.path}-${i}`} index={i} cap={12}>
            <PhotoCard photo={photo} onOpen={onOpen} />
          </StaggerItem>
        ))}
      </div>
    </>
  );
}
