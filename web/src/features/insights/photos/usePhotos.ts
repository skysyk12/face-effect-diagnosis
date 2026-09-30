"use client";

import { useMemo, useState } from "react";
import type { PhotoEntry } from "@/types";
import { api } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";

export interface PhotoGroup {
  date: string;
  items: PhotoEntry[];
}

/**
 * 照片数据 hook：范围选择 + 按日期分组（新→旧）。
 * 缓存键带 days（`logs:${days}`）——修复旧 TimelineGallery 静态键
 * 导致切换范围不重新拉取的问题。
 */
export function usePhotos() {
  const [days, setDays] = useState(30);
  const { data, loading, error } = useQuery(keys.logs(days), () => api.getLogs(days));
  const photos = data?.photos;

  const grouped = useMemo<PhotoGroup[]>(() => {
    if (!photos) return [];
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

  return { days, setDays, photos, grouped, loading, error };
}
