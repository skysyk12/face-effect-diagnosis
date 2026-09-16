"use client";

import { useEffect, useMemo, useRef } from "react";
import Markdown from "react-markdown";
import type { StoredAgentMessage } from "@/lib/agent/types";

/**
 * Message stream. Tool activity (assistant tool_calls + tool results) is
 * grouped into compact activity blocks; save_log results additionally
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
    const activity: RenderItem = {
      kind: "activity",
      key: `a${msg.id}`,
      calls: [{ name: msg.toolName ?? "unknown", result }],
    };
    items.push(activity);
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
        const activity: RenderItem & { kind: "activity" } = {
          kind: "activity",
          key: `a${msg.id}`,
          calls: [],
        };
        items.push(activity);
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
    <div className="mt-1 rounded-xl border border-[var(--lumina-border)] bg-[var(--lumina-green-soft)] px-3 py-2 text-[13px] leading-relaxed">
      <span className="font-medium">📋 {result.created ? "已记录" : "已更新"} {result.date}</span>
      <span className="text-[var(--lumina-text-secondary)]">
        {" "}
        · 泛红 {log.redness_score ?? "—"} · 痘痘 {log.acne_count ?? "—"}
        {log.sleep_hours !== null && log.sleep_hours !== undefined ? ` · 睡眠 ${log.sleep_hours}h` : ""}
      </span>
      {log.diet_tags?.length ? (
        <div className="text-xs text-[var(--lumina-text-tertiary)] mt-0.5">
          触发因素：{log.diet_tags.join("、")}
        </div>
      ) : null}
    </div>
  );
}

function ToolActivityBlock({ calls }: { calls: ActivityCall[] }) {
  return (
    <div className="flex justify-start">
      <div className="chat-bubble-ai px-4 py-3 text-[13px] min-w-[180px]">
        <div className="text-[0.68rem] font-medium text-[var(--lumina-text-tertiary)] uppercase tracking-wide mb-1.5">
          工具调用
        </div>
        <div className="space-y-2">
          {calls.map((call, i) => {
            const r = isToolResult(call.result) ? call.result : null;
            const failed = r && (r.error || r.ok === false);
            return (
              <div key={i}>
                <div className="flex items-center gap-1.5">
                  <span>{failed ? "⚠️" : "✅"}</span>
                  <span className="text-[var(--lumina-text-secondary)]">
                    {toolLabel(call.name)}
                  </span>
                </div>
                {failed && r?.error ? (
                  <div className="text-xs text-[var(--lumina-red)] mt-0.5 pl-5">{r.error}</div>
                ) : null}
                {call.name === "save_log" && r?.ok && r.log ? <LogResultCard result={r} /> : null}
              </div>
            );
          })}
        </div>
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
    <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-6 py-5">
      <div className="max-w-3xl mx-auto space-y-4">
        {messages !== null && messages.length === 0 && !sending && (
          <div className="flex justify-start">
            <div className="chat-bubble-ai px-4 py-3 text-[15px] leading-relaxed">
              <Markdown>{GREETING}</Markdown>
            </div>
          </div>
        )}

        {items.map((item) => {
          if (item.kind === "user") {
            return (
              <div key={item.key} className="flex justify-end">
                <div className="max-w-[80%] space-y-1.5">
                  {item.photoIds?.length ? (
                    <div className="flex gap-2 justify-end flex-wrap">
                      {item.photoIds.map((id) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={id}
                          src={`/api/images?id=${id}`}
                          alt={`照片 ${id}`}
                          className="w-20 h-20 rounded-xl object-cover border border-[var(--lumina-border)]"
                        />
                      ))}
                    </div>
                  ) : null}
                  <div className="chat-bubble-user px-4 py-2.5 text-[15px] leading-relaxed">
                    {item.content}
                  </div>
                </div>
              </div>
            );
          }
          if (item.kind === "activity") {
            return <ToolActivityBlock key={item.key} calls={item.calls} />;
          }
          return (
            <div key={item.key} className="flex justify-start">
              <div className="chat-bubble-ai px-4 py-2.5 text-[15px] leading-relaxed max-w-[85%]">
                <Markdown>{item.content}</Markdown>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="chat-bubble-ai px-4 py-2.5 text-[15px] text-[var(--lumina-text-tertiary)]">
              <span className="inline-block w-3.5 h-3.5 border-2 border-[var(--lumina-blue)] border-t-transparent rounded-full animate-spin align-[-2px] mr-2" />
              正在思考…
            </div>
          </div>
        )}

        {error && (
          <div className="flex justify-center">
            <button
              className="text-sm text-[var(--lumina-red)] bg-[var(--lumina-red-soft)] px-4 py-2 rounded-xl"
              onClick={onDismissError}
            >
              ⚠️ {error}（点击关闭）
            </button>
          </div>
        )}

        <div ref={endRef} />
      </div>
    </div>
  );
}
