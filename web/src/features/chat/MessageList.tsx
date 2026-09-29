"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import {
  Wrench,
  ChevronDown,
  CircleCheck,
  TriangleAlert,
  ClipboardCheck,
} from "lucide-react";
import type { StoredAgentMessage } from "@/lib/agent/types";
import { cn } from "@/lib/cn";
import { ErrorBanner } from "@/components/ui/error-banner";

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

/** 工具活动块：默认折叠为一行，save_log 数据卡片保持内联展开。 */
function ToolActivityBlock({ calls }: { calls: ActivityCall[] }) {
  const [expanded, setExpanded] = useState(false);
  const logCards = calls.filter((c) => {
    const r = isToolResult(c.result) ? c.result : null;
    return c.name === "save_log" && r?.ok && r.log;
  });

  return (
    <div className="flex justify-start pl-1">
      <div className="min-w-[200px] max-w-full">
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="glass flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-[0.78rem] text-ink-2 transition-colors hover:text-ink"
        >
          <Wrench size={13} className="text-accent" />
          调用了 {calls.length} 个工具
          <ChevronDown
            size={13}
            className={cn("transition-transform duration-200", expanded && "rotate-180")}
          />
        </button>

        {expanded && (
          <div className="glass mt-1.5 space-y-2 rounded-2xl px-3.5 py-3 text-[13px]">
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
          className="mt-1 w-[3px] shrink-0 self-stretch rounded-full"
          style={{ background: "var(--grad-accent)", boxShadow: "var(--glow-soft)" }}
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
        <span
          aria-hidden
          className="h-5 w-[3px] rounded-full"
          style={{ background: "var(--grad-accent)", boxShadow: "var(--glow-soft)" }}
        />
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

const GREETING =
  "你好，我是 Lumina ✨\n\n直接用一句话记录今天的皮肤状态，比如：\n- “今天泛红 4，痘痘 2 个，昨晚睡了 6.5 小时”\n- “下巴新长了 2 颗痘”\n\n也可以上传照片让我分析（需多模态模型），或问我“最近两周趋势怎么样”。";

interface Props {
  messages: StoredAgentMessage[] | null;
  sending: boolean;
  error: string | null;
  onDismissError: () => void;
}

export default function MessageList({ messages, sending, error, onDismissError }: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const items = useMemo(() => toRenderItems(messages ?? []), [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items.length, sending]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        {messages !== null && messages.length === 0 && !sending && (
          <AssistantRow content={GREETING} />
        )}

        {items.map((item) => {
          if (item.kind === "user") {
            return (
              <div key={item.key} className="flex justify-end">
                <div className="max-w-[80%] space-y-1.5">
                  {item.photoIds?.length ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {item.photoIds.map((id) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={id}
                          src={`/api/images?id=${id}`}
                          alt={`照片 ${id}`}
                          className="h-20 w-20 rounded-xl border border-line object-cover"
                        />
                      ))}
                    </div>
                  ) : null}
                  <div
                    className="rounded-[18px_18px_4px_18px] px-4 py-2.5 text-[15px] leading-relaxed text-white shadow-sm"
                    style={{ background: "var(--grad-user-bubble)" }}
                  >
                    {item.content}
                  </div>
                </div>
              </div>
            );
          }
          if (item.kind === "activity") {
            return <ToolActivityBlock key={item.key} calls={item.calls} />;
          }
          return <AssistantRow key={item.key} content={item.content} />;
        })}

        {sending && <ThinkingRow />}

        {error && (
          <div className="flex justify-center">
            <ErrorBanner message={error} onDismiss={onDismissError} className="max-w-xl" />
          </div>
        )}

        <div ref={endRef} />
      </div>
    </div>
  );
}
