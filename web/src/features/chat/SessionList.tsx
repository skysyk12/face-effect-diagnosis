"use client";

import type { Conversation } from "@/lib/agent/types";

interface Props {
  conversations: Conversation[] | null;
  activeId: number | null;
  className?: string;
  onSelect: (id: number) => void;
  onNew: () => void;
  onDelete: (id: number) => void;
}

function timeLabel(iso: string): string {
  return iso?.slice(5, 16) ?? "";
}

export default function SessionList({
  conversations,
  activeId,
  className = "",
  onSelect,
  onNew,
  onDelete,
}: Props) {
  return (
    <div className={`${className} flex-col py-3 px-2 gap-1 overflow-y-auto bg-white/40`}>
      <button
        className="lumina-btn-primary h-9 text-[13px] mb-2 mx-1"
        onClick={onNew}
      >
        ＋ 新对话
      </button>

      {conversations === null ? (
        <div className="text-xs text-[var(--lumina-text-tertiary)] px-2 py-2">加载中…</div>
      ) : conversations.length === 0 ? (
        <div className="text-xs text-[var(--lumina-text-tertiary)] px-2 py-2">
          还没有对话，开始第一个吧
        </div>
      ) : (
        conversations.map((c) => (
          <div
            key={c.id}
            className={`group flex items-center rounded-xl cursor-pointer transition-colors ${
              c.id === activeId
                ? "bg-[var(--lumina-blue)] text-white"
                : "hover:bg-black/[0.04] text-[var(--lumina-text)]"
            }`}
            onClick={() => onSelect(c.id)}
          >
            <div className="flex-1 min-w-0 px-3 py-2">
              <div className="text-[13px] truncate">{c.title}</div>
              <div
                className={`text-[0.65rem] ${
                  c.id === activeId ? "text-white/70" : "text-[var(--lumina-text-tertiary)]"
                }`}
              >
                {timeLabel(c.updatedAt)}
              </div>
            </div>
            <button
              className="shrink-0 w-7 h-7 mr-1 rounded-lg text-xs opacity-0 group-hover:opacity-70 hover:!opacity-100 hover:bg-black/10"
              title="删除对话"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(c.id);
              }}
            >
              🗑
            </button>
          </div>
        ))
      )}
    </div>
  );
}
