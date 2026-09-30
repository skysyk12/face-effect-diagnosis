import type { PhotoEntry } from "@/types";

/** 照片视图的共享常量与格式化助手。 */

export const PHOTO_RANGES = [
  { label: "7 天", days: 7 },
  { label: "30 天", days: 30 },
  { label: "90 天", days: 90 },
  { label: "全部", days: 365 },
] as const;

const SIDE_LABELS: Record<string, string> = {
  left: "左脸",
  right: "右脸",
  unknown: "未标注",
};

export function sideLabel(side: string): string {
  return SIDE_LABELS[side] ?? side;
}

export function imageUrl(photo: PhotoEntry): string {
  return `/api/images?id=${photo.id}`;
}

export function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("zh-CN", {
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateLong(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}
