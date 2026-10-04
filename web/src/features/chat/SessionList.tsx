"use client";

import { Plus, Trash2 } from "lucide-react";
import type { Conversation } from "@/lib/agent/types";
import { cn } from "@/lib/cn";
import { StaggerItem } from "@/lib/motion";

interface Props {
  conversations: Conversation[] | null;
  activeId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
  onDelete: (id: number) => void;
}

function timeLabel(iso: string): string {
  return iso?.slice(5, 16) ?? "";
}

/** 会话列表（单实例）：桌面放在左列容器，移动端放在 Dialog 里。 */
export default function SessionList({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
}: Props) {
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto px-2 py-3">
      <button
        className="mx-1 mb-2 flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-accent text-[13px] font-medium text-accent-ink transition-all hover:brightness-[1.06]"
        onClick={onNew}
      >
        <Plus size={15} />
        新对话
      </button>

      {conversations === null ? (
        <div className="px-2 py-2 text-xs text-ink-3">加载中…</div>
      ) : conversations.length === 0 ? (
        <div className="px-2 py-2 text-xs text-ink-3">还没有对话，开始第一个吧</div>
      ) : (
        conversations.map((c, i) => {
          const active = c.id === activeId;
          return (
            <StaggerItem key={c.id} index={i} gap={0.04}>
              <div
                className={cn(
                  "group flex cursor-pointer items-center rounded-xl transition-colors",
                  active ? "bg-accent-soft" : "hover:bg-surface-2"
                )}
                onClick={() => onSelect(c.id)}
              >
                <div className="min-w-0 flex-1 px-3 py-2">
                  <div
                    className={cn(
                      "truncate text-[13px]",
                      active ? "font-medium text-accent" : "text-ink"
                    )}
                  >
                    {c.title}
                  </div>
                  <div className="text-[0.65rem] text-ink-3">{timeLabel(c.updatedAt)}</div>
                </div>
                <button
                  className="mr-1 grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-3 opacity-0 transition-opacity hover:bg-surface hover:text-danger group-hover:opacity-100"
                  title="删除对话"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(c.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </StaggerItem>
          );
        })
      )}
    </div>
  );
}
