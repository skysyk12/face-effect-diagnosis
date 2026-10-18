"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { PhotoEntry, PhotoRow } from "@/types";
import { api } from "@/lib/api/client";
import { invalidatePhotoData } from "@/lib/api/keys";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Chip } from "@/components/ui/chip";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { cn } from "@/lib/cn";
import { formatDateLong, imageUrl, sideLabel } from "./utils";

const SIDE_OPTIONS = [
  { value: "left", label: "左脸" },
  { value: "right", label: "右脸" },
  { value: "unknown", label: "未标注" },
] as const;

/** API 返回的 PhotoRow 映射回时间线条目（指标绝不兜底成 0）。 */
function toEntry(row: PhotoRow): PhotoEntry {
  return {
    id: row.id,
    date: row.log_date,
    path: row.file_path,
    side: row.side,
    redness: row.analysis?.redness ?? null,
    acne: row.analysis?.acne_count ?? null,
  };
}

/**
 * 灯箱：看大图 + 元信息 + 照片管理（改侧脸标注 / 更正日期 / 删除）。
 * 原生 dialog，Esc/遮罩关闭；删除走 ConfirmDialog 二次确认。
 */
export function PhotoLightbox({
  photo,
  onClose,
  onChanged,
}: {
  photo: PhotoEntry | null;
  onClose: () => void;
  /** 侧脸/日期更新成功后回传最新条目，让父组件同步灯箱状态 */
  onChanged?: (photo: PhotoEntry) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const runUpdate = (body: { side?: "left" | "right" | "unknown"; date?: string }) => {
    if (!photo?.id || busy) return;
    setBusy(true);
    setActionError(null);
    void api
      .updatePhoto(photo.id, body)
      .then(({ photo: row }) => {
        invalidatePhotoData();
        onChanged?.(toEntry(row));
      })
      .catch((e) => setActionError(errorMessage(e, "更新失败")))
      .finally(() => setBusy(false));
  };

  const runDelete = () => {
    if (!photo?.id || busy) return;
    setBusy(true);
    setActionError(null);
    void api
      .deletePhoto(photo.id)
      .then(() => {
        setConfirmDelete(false);
        invalidatePhotoData();
        onClose();
      })
      .catch((e) => {
        setConfirmDelete(false);
        setActionError(errorMessage(e, "删除失败"));
      })
      .finally(() => setBusy(false));
  };

  return (
    <>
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
            className="max-h-[60vh] w-full rounded-xl bg-surface-2 object-contain"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{formatDateLong(photo.date)}</span>
            <span className="text-sm text-ink-3">{sideLabel(photo.side)}</span>
            {photo.redness === null && photo.acne === null ? (
              <span className="ml-auto text-[0.7rem] text-ink-3">未分析</span>
            ) : (
              <>
                <Chip color="red" className="ml-auto px-2 py-0.5 text-[0.7rem]">
                  红 {photo.redness ?? "—"}
                </Chip>
                <Chip color="purple" className="px-2 py-0.5 text-[0.7rem]">
                  痘 {photo.acne ?? "—"}
                </Chip>
              </>
            )}
          </div>

          {/* 管理：侧脸标注 / 更正日期 / 删除 */}
          {photo.id !== undefined && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-center gap-1.5" aria-label="侧脸标注">
                  {SIDE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      disabled={busy}
                      onClick={() => runUpdate({ side: o.value })}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1 text-xs transition-colors",
                        photo.side === o.value
                          ? "bg-accent-soft text-accent"
                          : "bg-surface-2 text-ink-2 hover:text-ink",
                        busy && "cursor-default opacity-50",
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <input
                  type="date"
                  aria-label="拍摄日期"
                  value={photo.date}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value && e.target.value !== photo.date) {
                      runUpdate({ date: e.target.value });
                    }
                  }}
                  className="h-8 cursor-pointer rounded-lg border border-line bg-surface px-2 text-xs text-ink outline-none transition-shadow focus:border-accent"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className={cn(
                    "ml-auto flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger",
                    busy && "cursor-default opacity-50",
                  )}
                >
                  <Trash2 size={13} />
                  删除
                </button>
              </div>
              {actionError ? (
                <ErrorBanner
                  message={actionError}
                  onDismiss={() => setActionError(null)}
                  className="mt-2"
                />
              ) : null}
            </div>
          )}
        </div>
      )}
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        title="删除这张照片？"
        description="照片文件和分析结果会一并删除，当日日志的评分不受影响。此操作不可撤销。"
        confirmLabel="删除"
        danger
        onConfirm={runDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
