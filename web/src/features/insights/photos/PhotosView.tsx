"use client";

import { useState } from "react";
import type { PhotoEntry } from "@/types";
import { Camera } from "lucide-react";
import { Tabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { usePhotos } from "./usePhotos";
import { PHOTO_RANGES } from "./utils";
import { PhotoGrid } from "./PhotoGrid";
import { PhotoTimeline } from "./PhotoTimeline";
import { PhotoCompare } from "./PhotoCompare";
import { PhotoLightbox } from "./PhotoLightbox";

type ViewMode = "grid" | "timeline" | "compare";

const MODE_OPTIONS: { value: ViewMode; label: string }[] = [
  { value: "grid", label: "网格" },
  { value: "timeline", label: "时间线" },
  { value: "compare", label: "对比" },
];

/**
 * 照片 tab（原 /timeline 页并入洞察）：范围 + 三种视图 + 灯箱。
 * 组装层——数据在 usePhotos，视图各自独立。
 */
export default function PhotosView() {
  const { days, setDays, photos, grouped, loading, error } = usePhotos();
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [lightbox, setLightbox] = useState<PhotoEntry | null>(null);

  if (loading && !photos) {
    return <div className="text-sm text-ink-3">加载照片中…</div>;
  }
  if (error) {
    return <ErrorBanner message={errorMessage(error, "照片加载失败")} />;
  }

  return (
    <div>
      {/* 过滤器：范围 + 视图模式 */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Tabs
          options={PHOTO_RANGES.map((r) => ({ value: String(r.days), label: r.label }))}
          value={String(days)}
          onChange={(v) => setDays(Number(v))}
        />
        <Tabs options={MODE_OPTIONS} value={viewMode} onChange={setViewMode} />
      </div>

      {!photos || photos.length === 0 ? (
        <EmptyState
          icon={<Camera size={40} />}
          title="还没有照片"
          description="回到对话页上传照片，AI 会自动记录与分析"
        />
      ) : viewMode === "grid" ? (
        <PhotoGrid photos={photos} onOpen={setLightbox} />
      ) : viewMode === "timeline" ? (
        <PhotoTimeline grouped={grouped} onOpen={setLightbox} />
      ) : (
        <PhotoCompare photos={photos} />
      )}

      <PhotoLightbox
        photo={lightbox}
        onClose={() => setLightbox(null)}
        onChanged={setLightbox}
      />
    </div>
  );
}
