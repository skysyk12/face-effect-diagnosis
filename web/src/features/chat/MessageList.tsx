"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import { AnimatePresence, motion } from "motion/react";
import {
  Wrench,
  ChevronDown,
  CircleCheck,
  TriangleAlert,
  ClipboardCheck,
  Sparkles,
} from "lucide-react";
import type { StoredAgentMessage, TurnEvent } from "@/lib/agent/types";
import { cn } from "@/lib/cn";
import { StaggerItem } from "@/lib/motion";
import { ErrorBanner } from "@/components/ui/error-banner";
import LiveTurnView from "./LiveTurnView";

/**
 * Message stream. Tool activity (assistant tool_calls + tool results) is
 * grouped into collapsible activity blocks; save_log results additionally
 * render an inline data card. Rendering derives from the stored history,
 * so past conversations look identical to live ones.
 */

interface ActivityCall {
  name: string;
  result: unknown;
}

type RenderItem =
  | { kind: "user"; key: string; content: string; photoIds?: number[] }
  | { kind: "assistant"; key: string; content: string }
  | { kind: "activity"; key: string; calls: ActivityCall[] };

function toRenderItems(messages: StoredAgentMessage[]): RenderItem[] {
  const items: RenderItem[] = [];

  const attach = (msg: StoredAgentMessage) => {
    let result: unknown = null;
    try {
      result = JSON.parse(msg.content);
    } catch {
      result = { error: msg.content };
    }
    const last = items[items.length - 1];
    if (last && last.kind === "activity") {
      last.calls.push({ name: msg.toolName ?? "unknown", result });
      return;
    }
    items.push({
      kind: "activity",
      key: `a${msg.id}`,
      calls: [{ name: msg.toolName ?? "unknown", result }],
    });
  };

  for (const msg of messages) {
    if (msg.role === "user") {
      items.push({
        kind: "user",
        key: `u${msg.id}`,
        content: msg.content,
        photoIds: msg.photoIds,
      });
    } else if (msg.role === "assistant") {
      if (msg.toolCalls?.length) {
        items.push({ kind: "activity", key: `a${msg.id}`, calls: [] });
        if (msg.content) {
          items.push({ kind: "assistant", key: `t${msg.id}`, content: msg.content });
        }
      } else {
        items.push({ kind: "assistant", key: `t${msg.id}`, content: msg.content });
      }
    } else {
      attach(msg);
    }
  }
  return items;
}

const TOOL_LABELS: Record<string, string> = {
  query_logs: "查询历史记录",
  get_log_stats: "统计近期趋势",
  get_today_context: "获取今日情况",
  save_log: "保存记录",
  list_photos: "查看照片档案",
  analyze_photo: "分析照片",
  get_profile: "读取档案",
  update_profile: "更新档案",
  list_products: "查看产品库",
  get_routine: "查看护肤流程",
  complete_routine: "完成护肤打卡",
  save_memory: "保存记忆",
  search_memories: "检索记忆",
  compare_photos: "对比照片",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

interface ToolResultShape {
  ok?: boolean;
  error?: string;
  created?: boolean;
  date?: string;
  log?: {
    redness_score: number | null;
    acne_count: number | null;
    sleep_hours: number | null;
    diet_tags: string[];
    skin_notes: string | null;
  };
  /** analyze_photo 成功结果 */
  photo_id?: number;
  analysis?: {
    redness: number | null;
    acne_count: number | null;
    summary: string;
  };
  /** complete_routine 结果 */
  routine_type?: "morning" | "evening";
  streak_days?: number;
  /** compare_photos 成功结果（Phase 10） */
  comparison_id?: number;
  comparable?: boolean;
  overall?: "improved" | "worsened" | "stable" | "unclear";
  narrative?: string;
  findings?: string[];
  caveats?: string;
  metrics?: {
    redness: { before: number | null; after: number | null; delta: number | null };
    acne: { before: number | null; after: number | null; delta: number | null };
  };
  before?: { photo_id: number; date: string | null };
  after?: { photo_id: number; date: string | null };
}

function isToolResult(value: unknown): value is ToolResultShape {
  return !!value && typeof value === "object";
}

function LogResultCard({ result }: { result: ToolResultShape }) {
  const log = result.log;
  if (!log) return null;
  return (
    <div className="mt-2 rounded-xl border border-line bg-success-soft px-3 py-2 text-[13px] leading-relaxed">
      <span className="flex items-center gap-1.5 font-medium text-success">
        <ClipboardCheck size={14} />
        {result.created ? "已记录" : "已更新"} {result.date}
      </span>
      <span className="text-ink-2">
        泛红 {log.redness_score ?? "—"} · 痘痘 {log.acne_count ?? "—"}
        {log.sleep_hours !== null && log.sleep_hours !== undefined
          ? ` · 睡眠 ${log.sleep_hours}h`
          : ""}
      </span>
      {log.diet_tags?.length ? (
        <div className="mt-0.5 text-xs text-ink-3">触发因素：{log.diet_tags.join("、")}</div>
      ) : null}
    </div>
  );
}

/** analyze_photo 富卡片：缩略图 + 指标 chip + 总结（点击缩略图放大）。 */
function PhotoAnalysisCard({
  result,
  onPhotoClick,
}: {
  result: ToolResultShape;
  onPhotoClick?: (id: number) => void;
}) {
  const analysis = result.analysis;
  if (!analysis || !result.photo_id) return null;
  return (
    <div className="mt-2 flex gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-[13px] leading-relaxed">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/images?id=${result.photo_id}`}
        alt={`照片 ${result.photo_id}`}
        onClick={() => onPhotoClick?.(result.photo_id!)}
        className="h-16 w-16 shrink-0 cursor-zoom-in rounded-lg border border-line object-cover"
      />
      <div className="min-w-0">
        <span className="flex items-center gap-1.5 font-medium text-accent">
          <Sparkles size={13} />
          照片分析{result.date ? ` · ${result.date}` : ""}
        </span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
            泛红 {analysis.redness ?? "—"}/10
          </span>
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
            痘痘 {analysis.acne_count ?? "—"} 颗
          </span>
        </div>
        {analysis.summary ? (
          <div className="mt-1 line-clamp-2 text-xs text-ink-3">{analysis.summary}</div>
        ) : null}
      </div>
    </div>
  );
}

/** complete_routine 富卡片：打卡结果 + 连续天数。 */
function RoutineCheckinCard({ result }: { result: ToolResultShape }) {
  const label = result.routine_type === "morning" ? "早安" : "晚安";
  return (
    <div className="mt-2 rounded-xl border border-line bg-success-soft px-3 py-2 text-[13px] leading-relaxed">
      <span className="flex items-center gap-1.5 font-medium text-success">
        <CircleCheck size={14} />
        {result.created ? `${label}流程打卡成功` : `今天${label}流程已打过卡`}
      </span>
      {result.streak_days !== undefined && result.streak_days > 0 ? (
        <span className="text-ink-2">连续打卡 {result.streak_days} 天</span>
      ) : null}
    </div>
  );
}

const OVERALL_LABELS: Record<string, { label: string; cls: string }> = {
  improved: { label: "好转", cls: "bg-success-soft text-success" },
  worsened: { label: "加重", cls: "bg-danger-soft text-danger" },
  stable: { label: "稳定", cls: "bg-surface-2 text-ink-2" },
  unclear: { label: "不明确", cls: "bg-warning-soft text-warning" },
};

function DeltaChip({ label, m }: { label: string; m?: { before: number | null; after: number | null; delta: number | null } }) {
  if (!m || m.delta === null) return null;
  const color = m.delta < 0 ? "text-success" : m.delta > 0 ? "text-danger" : "text-ink-2";
  return (
    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">
      {label} {m.before ?? "—"}→{m.after ?? "—"}
      <span className={cn("ml-1 font-medium", color)}>
        （{m.delta > 0 ? "+" : ""}{m.delta}）
      </span>
    </span>
  );
}

/** compare_photos 富卡片：前后缩略图 + overall 徽章 + narrative + 指标 delta。 */
function ComparisonCard({
  result,
  onPhotoClick,
}: {
  result: ToolResultShape;
  onPhotoClick?: (id: number) => void;
}) {
  if (!result.comparison_id || !result.before || !result.after) return null;
  const overall = OVERALL_LABELS[result.overall ?? "unclear"] ?? OVERALL_LABELS.unclear;

  if (result.comparable === false) {
    return (
      <div className="mt-2 rounded-xl border border-line bg-warning-soft px-3 py-2 text-[13px] leading-relaxed">
        <span className="flex items-center gap-1.5 font-medium text-warning">
          <TriangleAlert size={14} />
          两张照片不适合直接对比
        </span>
        <div className="mt-0.5 text-xs text-ink-2">{result.narrative || "部位或朝向不一致"}</div>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-[13px] leading-relaxed">
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 font-medium text-accent">
          <Sparkles size={13} />
          照片对比
        </span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", overall.cls)}>
          {overall.label}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        {[
          { meta: result.before, tag: "前" },
          { meta: result.after, tag: "后" },
        ].map(({ meta, tag }) => (
          <div key={tag} className="flex items-center gap-1.5">
            <span className="text-xs text-ink-3">{tag}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/images?id=${meta.photo_id}`}
              alt={`${tag} ${meta.date ?? ""}`}
              onClick={() => onPhotoClick?.(meta.photo_id)}
              className="h-14 w-14 cursor-zoom-in rounded-lg border border-line object-cover"
            />
            <span className="text-xs text-ink-3">{meta.date ?? ""}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <DeltaChip label="泛红" m={result.metrics?.redness} />
        <DeltaChip label="痘痘" m={result.metrics?.acne} />
      </div>
      {result.narrative ? <div className="mt-1.5 text-ink-2">{result.narrative}</div> : null}
      {result.findings?.length ? (
        <ul className="mt-1 list-inside list-disc text-xs text-ink-3">
          {result.findings.slice(0, 4).map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
      ) : null}
      {result.caveats ? <div className="mt-1 text-xs text-ink-3">⚠ {result.caveats}</div> : null}
    </div>
  );
}

/** 工具活动块：默认折叠为一行，save_log/analyze_photo/complete_routine 数据卡片保持内联展开。 */
function ToolActivityBlock({
  calls,
  onPhotoClick,
}: {
  calls: ActivityCall[];
  onPhotoClick?: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const logCards = calls.filter((c) => {
    const r = isToolResult(c.result) ? c.result : null;
    return c.name === "save_log" && r?.ok && r.log;
  });
  const photoCards = calls.filter((c) => {
    const r = isToolResult(c.result) ? c.result : null;
    return c.name === "analyze_photo" && r?.ok && r.analysis && r.photo_id;
  });
  const routineCards = calls.filter((c) => {
    const r = isToolResult(c.result) ? c.result : null;
    return (
      c.name === "complete_routine" &&
      r !== null &&
      !r.error &&
      r.routine_type !== undefined
    );
  });
  const comparisonCards = calls.filter((c) => {
    const r = isToolResult(c.result) ? c.result : null;
    return c.name === "compare_photos" && r?.ok && r.comparison_id;
  });

  return (
    <div className="flex justify-start pl-1">
      <div className="min-w-[200px] max-w-full">
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 text-[0.78rem] text-ink-2 transition-colors hover:text-ink"
        >
          <Wrench size={13} className="text-accent" />
          调用了 {calls.length} 个工具
          <ChevronDown
            size={13}
            className={cn("transition-transform duration-200", expanded && "rotate-180")}
          />
        </button>

        {expanded && (
          <div className="mt-1.5 space-y-2 rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px]">
            {calls.map((call, i) => {
              const r = isToolResult(call.result) ? call.result : null;
              const failed = r && (r.error || r.ok === false);
              return (
                <div key={i}>
                  <div className="flex items-center gap-1.5">
                    {failed ? (
                      <TriangleAlert size={13} className="shrink-0 text-danger" />
                    ) : (
                      <CircleCheck size={13} className="shrink-0 text-success" />
                    )}
                    <span className="text-ink-2">{toolLabel(call.name)}</span>
                  </div>
                  {failed && r?.error ? (
                    <div className="mt-0.5 pl-5 text-xs text-danger">{r.error}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {logCards.map((call, i) => {
          const r = call.result as ToolResultShape;
          return <LogResultCard key={i} result={r} />;
        })}
        {photoCards.map((call, i) => (
          <PhotoAnalysisCard
            key={i}
            result={call.result as ToolResultShape}
            onPhotoClick={onPhotoClick}
          />
        ))}
        {routineCards.map((call, i) => (
          <RoutineCheckinCard key={i} result={call.result as ToolResultShape} />
        ))}
        {comparisonCards.map((call, i) => (
          <ComparisonCard
            key={i}
            result={call.result as ToolResultShape}
            onPhotoClick={onPhotoClick}
          />
        ))}
      </div>
    </div>
  );
}

/** AI 原生排版：accent 渐变竖条 + 宽栏 markdown（无气泡）。 */
function AssistantRow({ content }: { content: string }) {
  return (
    <div className="flex justify-start">
      <div className="flex max-w-[92%] gap-3 md:max-w-[85%]">
        <span
          aria-hidden
          className="mt-1 w-[3px] shrink-0 self-stretch rounded-full bg-accent"
        />
        <div className="md-body min-w-0 py-0.5 text-[15px] leading-relaxed">
          <Markdown>{content}</Markdown>
        </div>
      </div>
    </div>
  );
}

function ThinkingRow() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-3">
        <span aria-hidden className="h-5 w-[3px] rounded-full bg-accent" />
        <span className="flex items-center gap-1.5 py-1">
          <span className="thinking-dot" />
          <span className="thinking-dot" />
          <span className="thinking-dot" />
        </span>
        <span className="text-sm text-ink-3">正在思考</span>
      </div>
    </div>
  );
}

/** 用户消息气泡：实心 accent + 大圆角（空态问候在 ChatPage 的 EmptyHero）。 */
function UserMessageRow({
  item,
  onPhotoClick,
}: {
  item: Extract<RenderItem, { kind: "user" }>;
  onPhotoClick?: (id: number) => void;
}) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] space-y-1.5">
        {item.photoIds?.length ? (
          <div className="flex flex-wrap justify-end gap-2">
            {item.photoIds.map((id) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={id}
                src={`/api/images?id=${id}`}
                alt={`照片 ${id}`}
                onClick={() => onPhotoClick?.(id)}
                className="h-20 w-20 cursor-zoom-in rounded-xl border border-line object-cover"
              />
            ))}
          </div>
        ) : null}
        <div className="rounded-[1.375rem] bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-accent-ink shadow-sm">
          {item.content}
        </div>
      </div>
    </div>
  );
}

interface Props {
  messages: StoredAgentMessage[] | null;
  sending: boolean;
  error: string | null;
  onDismissError: () => void;
  /** 流式进行中的实时状态（工具活动 + 逐字文本） */
  live?: { events: TurnEvent[]; streamingText: string };
}

export default function MessageList({ messages, sending, error, onDismissError, live }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const items = useMemo(() => toRenderItems(messages ?? []), [messages]);
  const [lightboxId, setLightboxId] = useState<number | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items.length, sending, live?.streamingText.length]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        {/* 首屏交错入场（StaggerItem 延迟封顶第 10 条，新消息挂载时同样淡入） */}
        {items.map((item, i) => (
          <StaggerItem key={item.key} index={i}>
            {item.kind === "user" ? (
              <UserMessageRow item={item} onPhotoClick={setLightboxId} />
            ) : item.kind === "activity" ? (
              <ToolActivityBlock calls={item.calls} onPhotoClick={setLightboxId} />
            ) : (
              <AssistantRow content={item.content} />
            )}
          </StaggerItem>
        ))}

        {sending &&
          (live ? (
            <LiveTurnView events={live.events} streamingText={live.streamingText} />
          ) : (
            <ThinkingRow />
          ))}

        {error && (
          <div className="flex justify-center">
            <ErrorBanner message={error} onDismiss={onDismissError} className="max-w-xl" />
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* 照片 lightbox（消息内缩略图点击放大，无新依赖） */}
      <AnimatePresence>
        {lightboxId !== null && (
          <motion.div
            className="fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-black/70 p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setLightboxId(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img
              src={`/api/images?id=${lightboxId}`}
              alt={`照片 ${lightboxId}`}
              className="max-h-[calc(100dvh-3rem)] max-w-[calc(100vw-3rem)] rounded-2xl object-contain shadow-pop"
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 26 }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
