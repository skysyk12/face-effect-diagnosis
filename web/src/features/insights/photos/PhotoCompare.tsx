"use client";

import { useEffect, useMemo, useState } from "react";
import type { PhotoEntry } from "@/types";
import { LoaderCircle, Sparkles, TriangleAlert } from "lucide-react";
import { api, type ComparisonItem } from "@/lib/api/client";
import { errorMessage } from "@/components/ui/error-banner";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Pressable } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { daysBetween, formatDateLong, imageUrl, sideLabel } from "./utils";

const OVERALL_LABELS: Record<string, { label: string; cls: string }> = {
  improved: { label: "好转", cls: "bg-success-soft text-success" },
  worsened: { label: "加重", cls: "bg-danger-soft text-danger" },
  stable: { label: "稳定", cls: "bg-surface-2 text-ink-2" },
  unclear: { label: "不明确", cls: "bg-warning-soft text-warning" },
};

/** AI 对比结果卡（缓存与新生成共用渲染）。 */
function AiComparisonCard({ comparison }: { comparison: ComparisonItem }) {
  const r = comparison.result;
  const overall = OVERALL_LABELS[r.overall] ?? OVERALL_LABELS.unclear;

  if (!r.comparable) {
    return (
      <Card className="mt-4 border-warning/40 bg-warning-soft px-4 py-3 text-sm">
        <div className="flex items-center gap-1.5 font-medium text-warning">
          <TriangleAlert size={14} />
          两张照片不适合直接对比
        </div>
        <div className="mt-1 text-ink-2">{r.reason ?? "部位或朝向不一致"}</div>
        <div className="mt-1 text-xs text-ink-3">建议选择同一侧脸、相近构图的两张照片。</div>
      </Card>
    );
  }

  return (
    <Card className="mt-4 px-4 py-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 font-medium text-accent">
          <Sparkles size={14} />
          AI 对比分析
        </span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", overall.cls)}>
          {overall.label}
        </span>
        <span className="text-xs text-ink-3">{comparison.model}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(["redness", "acne"] as const).map((k) => {
          const m = r.metrics[k];
          if (m.delta === null) return null;
          const color = m.delta < 0 ? "text-success" : m.delta > 0 ? "text-danger" : "text-ink-2";
          return (
            <span key={k} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
              {k === "redness" ? "泛红" : "痘痘"} {m.before ?? "—"}→{m.after ?? "—"}
              <span className={cn("ml-1 font-medium", color)}>
                （{m.delta > 0 ? "+" : ""}
                {m.delta}）
              </span>
            </span>
          );
        })}
      </div>
      {r.narrative ? <div className="mt-2 leading-relaxed text-ink-2">{r.narrative}</div> : null}
      {r.findings.length ? (
        <ul className="mt-1.5 list-inside list-disc text-xs text-ink-3">
          {r.findings.slice(0, 4).map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      ) : null}
      {r.caveats ? <div className="mt-1.5 text-xs text-ink-3">⚠ {r.caveats}</div> : null}
    </Card>
  );
}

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

  // AI 对比（Phase 10）：选择变化 → 查缓存；按钮点击 → 生成或查看
  const [comparison, setComparison] = useState<ComparisonItem | null>(null);
  const [cached, setCached] = useState(false);
  const [cmpRunning, setCmpRunning] = useState(false);
  const [cmpError, setCmpError] = useState<string | null>(null);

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

  const rednessDiff =
    before?.redness != null && after?.redness != null ? after.redness - before.redness : null;
  const acneDiff =
    before?.acne != null && after?.acne != null ? after.acne - before.acne : null;
  const gapDays =
    effectiveBefore && effectiveAfter
      ? Math.abs(daysBetween(effectiveBefore, effectiveAfter))
      : 0;

  const beforeId = before?.id;
  const afterId = after?.id;

  // 选择变化：重置结果并查缓存（决定按钮文案"查看/生成"）
  useEffect(() => {
    setComparison(null);
    setCached(false);
    setCmpError(null);
    if (!beforeId || !afterId || beforeId === afterId) return;
    let cancelled = false;
    void api
      .getComparison(beforeId, afterId)
      .then((res) => {
        if (!cancelled && res.comparison) setCached(true);
      })
      .catch(() => {
        /* 缓存探测失败不阻塞：按钮按"生成"展示 */
      });
    return () => {
      cancelled = true;
    };
  }, [beforeId, afterId]);

  const runCompare = () => {
    if (!beforeId || !afterId || cmpRunning) return;
    setCmpRunning(true);
    setCmpError(null);
    void api
      .comparePhotos({ before_photo_id: beforeId, after_photo_id: afterId })
      .then((res) => {
        setComparison(res.comparison);
        setCached(res.cached);
      })
      .catch((e) => setCmpError(errorMessage(e, "AI 对比失败")))
      .finally(() => setCmpRunning(false));
  };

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
              ariaLabel={`${col.label}日期`}
              value={col.date}
              onChange={(v) => {
                col.setDate(v);
                col.setIdx(0);
              }}
              options={uniqueDates.map((d) => ({ value: d, label: formatDateLong(d) }))}
            />
            {col.list.length > 1 && (
              <Select
                className="mb-3 w-full"
                ariaLabel={`${col.label}照片`}
                value={String(Math.min(col.idx, col.list.length - 1))}
                onChange={(v) => col.setIdx(Number(v))}
                options={col.list.map((p, i) => ({
                  value: String(i),
                  label: sideLabel(p.side),
                }))}
              />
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
                    <div className="text-2xl font-semibold">{col.photo.redness ?? "—"}</div>
                  </Card>
                  <Card className="flex-1 py-3 text-center">
                    <div className="text-xs text-ink-3">痘痘</div>
                    <div className="text-2xl font-semibold">{col.photo.acne ?? "—"}</div>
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

          {/* ✨ AI 对比分析（已缓存显示"查看"） */}
          {beforeId && afterId && beforeId !== afterId && (
            <div className="mt-6">
              <Pressable
                onClick={runCompare}
                disabled={cmpRunning}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink",
                  cmpRunning && "cursor-default opacity-60",
                )}
              >
                {cmpRunning ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                {cmpRunning ? "正在对比…" : cached ? "查看 AI 对比分析" : "✨ AI 对比分析"}
              </Pressable>
              {cmpError ? <div className="mt-2 text-xs text-danger">{cmpError}</div> : null}
            </div>
          )}
        </Card>
      )}

      {comparison && <AiComparisonCard comparison={comparison} />}
    </div>
  );
}

function DiffValue({ label, diff }: { label: string; diff: number | null }) {
  return (
    <div>
      <div className="text-sm text-ink-3">{label}</div>
      {diff === null ? (
        <div className="text-4xl font-semibold text-ink-3">—</div>
      ) : (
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
      )}
    </div>
  );
}
