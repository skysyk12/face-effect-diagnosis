"use client";

import Markdown from "react-markdown";
import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import type { TurnEvent } from "@/lib/agent/types";

/**
 * 流式回合的实时视图：工具活动行（spinner→对勾）+ 逐字文本（光标）。
 * 只在发送中渲染；done 后由全量重拉的历史接管（两者视觉对齐）。
 */

interface LiveActivity {
  key: string;
  label: string;
  pending: boolean;
  failed: boolean;
}

/** tool_start 开一行，配对到最近一个未完成的 tool_start 收尾。 */
function toActivities(events: TurnEvent[]): LiveActivity[] {
  const acts: LiveActivity[] = [];
  for (const e of events) {
    if (e.type === "tool_start") {
      acts.push({ key: `s${e.seq}`, label: e.display, pending: true, failed: false });
    } else if (e.type === "tool_end") {
      const open = [...acts].reverse().find((a) => a.pending);
      if (open) {
        open.pending = false;
        open.failed = e.ok === false;
        if (e.display) open.label = e.display;
      } else {
        acts.push({ key: `e${e.seq}`, label: e.display, pending: false, failed: e.ok === false });
      }
    } else if (e.type === "error") {
      acts.push({ key: `x${e.seq}`, label: e.display, pending: false, failed: true });
    }
  }
  return acts;
}

function ThinkingDots() {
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

interface Props {
  events: TurnEvent[];
  streamingText: string;
}

export default function LiveTurnView({ events, streamingText }: Props) {
  const acts = toActivities(events);

  return (
    <div className="space-y-3">
      {acts.length > 0 && (
        <div className="flex justify-start pl-1">
          <div className="space-y-1.5 rounded-2xl bg-surface-2 px-3.5 py-3 text-[13px]">
            {acts.map((a) => (
              <div key={a.key} className="flex items-center gap-1.5">
                {a.pending ? (
                  <LoaderCircle size={13} className="shrink-0 animate-spin text-accent" />
                ) : a.failed ? (
                  <TriangleAlert size={13} className="shrink-0 text-danger" />
                ) : (
                  <CircleCheck size={13} className="shrink-0 text-success" />
                )}
                <span className="text-ink-2">{a.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {streamingText ? (
        <div className="flex justify-start">
          <div className="flex max-w-[92%] gap-3 md:max-w-[85%]">
            <span
              aria-hidden
              className="mt-1 w-[3px] shrink-0 self-stretch rounded-full bg-accent"
            />
            <div className="md-body min-w-0 py-0.5 text-[15px] leading-relaxed">
              <Markdown>{streamingText}</Markdown>
              <span className="ml-0.5 inline-block h-4 w-[2px] animate-pulse rounded-full bg-accent align-text-bottom" />
            </div>
          </div>
        </div>
      ) : acts.length === 0 ? (
        <ThinkingDots />
      ) : null}
    </div>
  );
}
