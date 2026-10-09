"use client";

import { useState } from "react";
import Markdown from "react-markdown";
import { CalendarRange, ChevronDown, LoaderCircle, Sparkles } from "lucide-react";
import { api } from "@/lib/api/client";
import { invalidate, useQuery } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import { Card, CardHeader } from "@/components/ui/card";
import { errorMessage } from "@/components/ui/error-banner";
import { Pressable } from "@/lib/motion";
import { cn } from "@/lib/cn";

function weekLabel(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const fmt = (dt: Date) =>
    dt.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric", timeZone: "UTC" });
  return `${fmt(start)} – ${fmt(end)}`;
}

/** AI 周报卡（Phase 10）：生成/覆盖本周周报 + 历史列表（点击展开对应周）。 */
export default function WeeklyReportCard() {
  const { data, error } = useQuery(keys.weeklyReports, () => api.listWeeklyReports());
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const reports = data?.reports ?? [];
  const selected = reports.find((r) => r.week_start === selectedWeek) ?? reports[0] ?? null;

  const generate = () => {
    if (generating) return;
    setGenerating(true);
    setGenError(null);
    void api
      .generateWeeklyReport()
      .then(() => {
        setSelectedWeek(null);
        invalidate(keys.weeklyReports);
      })
      .catch((e) => setGenError(errorMessage(e, "周报生成失败")))
      .finally(() => setGenerating(false));
  };

  return (
    <Card className="mb-6 p-4">
      <div className="flex items-center justify-between gap-3">
        <CardHeader className="flex items-center gap-1.5">
          <CalendarRange size={15} className="text-accent" />
          AI 周报
        </CardHeader>
        <Pressable
          onClick={generate}
          disabled={generating}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-[0.82rem] font-medium text-accent-ink",
            generating && "cursor-default opacity-60",
          )}
        >
          {generating ? (
            <LoaderCircle size={13} className="animate-spin" />
          ) : (
            <Sparkles size={13} />
          )}
          {generating ? "正在生成…" : reports.length ? "重新生成本周周报" : "生成本周周报"}
        </Pressable>
      </div>

      {error ? <div className="mt-2 text-xs text-danger">{errorMessage(error, "周报加载失败")}</div> : null}
      {genError ? <div className="mt-2 text-xs text-danger">{genError}</div> : null}

      {selected ? (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center gap-2 text-xs text-ink-3">
            <span className="font-medium text-ink-2">{weekLabel(selected.week_start)}</span>
            <span>记录 {selected.log_days}/7 天</span>
            <span>{selected.model}</span>
          </div>
          <div className="md-body text-[0.9rem] leading-relaxed">
            <Markdown>{selected.content}</Markdown>
          </div>
        </div>
      ) : (
        <div className="mt-2 text-sm text-ink-3">
          还没有周报。点击右上角按钮，基于近两周记录与照片对比生成一份。
        </div>
      )}

      {reports.length > 1 && (
        <div className="mt-3 border-t border-line pt-2.5">
          <button
            onClick={() => setHistoryOpen((v) => !v)}
            aria-expanded={historyOpen}
            className="flex cursor-pointer items-center gap-1 text-xs text-ink-3 hover:text-ink"
          >
            历史周报（{reports.length}）
            <ChevronDown size={12} className={cn("transition-transform", historyOpen && "rotate-180")} />
          </button>
          {historyOpen && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {reports.map((r) => (
                <button
                  key={r.week_start}
                  onClick={() => setSelectedWeek(r.week_start)}
                  className={cn(
                    "cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors",
                    selected?.week_start === r.week_start
                      ? "bg-accent-soft text-accent"
                      : "bg-surface-2 text-ink-2 hover:text-ink",
                  )}
                >
                  {weekLabel(r.week_start)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
