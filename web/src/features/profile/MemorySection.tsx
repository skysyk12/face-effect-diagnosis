"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Brain, Plus, Trash2 } from "lucide-react";
import { api, type MemoryItem } from "@/lib/api/client";
import { useQuery } from "@/lib/api/hooks";
import { invalidateMemories, keys } from "@/lib/api/keys";
import {
  MEMORY_KIND_LABELS,
  MEMORY_KINDS,
  MEMORY_SOURCE_LABELS,
  type MemoryKind,
} from "@/lib/constants";
import { CardHeader } from "@/components/ui/card";
import { ErrorBanner, errorMessage } from "@/components/ui/error-banner";
import { Pressable, StaggerItem } from "@/lib/motion";
import { cn } from "@/lib/cn";

/** 分组展示顺序：计划/偏好优先，事实/洞察其次，经历最后。 */
const KIND_ORDER: MemoryKind[] = ["plan", "preference", "fact", "insight", "episode"];

function MemoryRow({
  memory,
  archived,
  onAction,
}: {
  memory: MemoryItem;
  archived: boolean;
  onAction: (action: () => Promise<unknown>) => void;
}) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[0.9rem] leading-relaxed">{memory.content}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.7rem] text-ink-3">
          <span>{MEMORY_SOURCE_LABELS[memory.source] ?? memory.source}</span>
          <span aria-label={`重要度 ${memory.importance}`}>
            {"●".repeat(memory.importance)}
            <span className="opacity-25">{"●".repeat(5 - memory.importance)}</span>
          </span>
          {memory.tags.map((t) => (
            <span key={t} className="rounded-full bg-surface-2 px-1.5 py-px">
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        {archived ? (
          <Pressable
            onClick={() => onAction(() => api.setMemoryStatus(memory.id, "active"))}
            title="恢复为活跃"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <ArchiveRestore size={14} />
          </Pressable>
        ) : (
          <Pressable
            onClick={() => onAction(() => api.setMemoryStatus(memory.id, "superseded"))}
            title="归档（已过时）"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <Archive size={14} />
          </Pressable>
        )}
        <Pressable
          onClick={() => onAction(() => api.deleteMemory(memory.id))}
          title="删除"
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-ink-3 hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={14} />
        </Pressable>
      </div>
    </div>
  );
}

/** 长期记忆分区：按 kind 分组 + 来源/重要度标签 + 状态切换 + 手动增删（软删）。 */
export default function MemorySection() {
  const [showArchived, setShowArchived] = useState(false);
  const status = showArchived ? "superseded" : "active";
  // key 随 status 变化：切换视图才会重新拉取（useQuery 按 key 缓存/订阅）。
  const { data, error } = useQuery(keys.memories(status), () => api.listMemories(status));
  const [actionError, setActionError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftKind, setDraftKind] = useState<MemoryKind>("fact");
  const [adding, setAdding] = useState(false);

  const runAction = (action: () => Promise<unknown>) => {
    setActionError(null);
    void action()
      .then(() => invalidateMemories())
      .catch((e) => setActionError(errorMessage(e, "操作失败")));
  };

  const addManual = () => {
    const content = draft.trim();
    if (content.length < 4 || adding) return;
    setAdding(true);
    setActionError(null);
    void api
      .addMemory({ content, kind: draftKind })
      .then(() => {
        setDraft("");
        invalidateMemories();
      })
      .catch((e) => setActionError(errorMessage(e, "添加失败")))
      .finally(() => setAdding(false));
  };

  const memories = data?.memories ?? [];
  const groups = KIND_ORDER.map((kind) => ({
    kind,
    items: memories.filter((m) => m.kind === kind),
  })).filter((g) => g.items.length > 0);

  return (
    <section aria-label="长期记忆" className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <CardHeader className="flex items-center gap-1.5">
          <Brain size={15} className="text-accent" />
          长期记忆
        </CardHeader>
        <button
          onClick={() => setShowArchived((v) => !v)}
          className={cn(
            "cursor-pointer rounded-full px-3 py-1 text-xs transition-colors",
            showArchived ? "bg-accent-soft text-accent" : "bg-surface-2 text-ink-2 hover:text-ink",
          )}
        >
          {showArchived ? "查看活跃记忆" : "查看已归档"}
        </button>
      </div>

      {error ? <ErrorBanner message={errorMessage(error, "记忆加载失败")} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} className="mb-2" />
      ) : null}

      {/* 手动添加 */}
      {!showArchived && (
        <div className="mb-3 flex gap-1.5">
          <select
            value={draftKind}
            onChange={(e) => setDraftKind(e.target.value as MemoryKind)}
            className="shrink-0 cursor-pointer rounded-xl border border-line bg-surface px-2 text-sm outline-none"
            aria-label="记忆分类"
          >
            {MEMORY_KINDS.map((k) => (
              <option key={k} value={k}>
                {MEMORY_KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) addManual();
            }}
            placeholder="手动记一条，如：11 月要去海边出差，注意防晒"
            className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none placeholder:text-ink-3 focus:border-accent"
          />
          <Pressable
            onClick={addManual}
            disabled={draft.trim().length < 4 || adding}
            title="添加记忆"
            className={cn(
              "grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-accent text-accent-ink",
              (draft.trim().length < 4 || adding) && "cursor-default opacity-40",
            )}
          >
            <Plus size={16} strokeWidth={2.5} />
          </Pressable>
        </div>
      )}

      {memories.length === 0 ? (
        <div className="text-sm text-ink-3">
          {showArchived
            ? "没有已归档的记忆。"
            : "还没有长期记忆。在对话里分享你的计划、偏好和经历，我会自动记住。"}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <section key={g.kind} aria-label={MEMORY_KIND_LABELS[g.kind]}>
              <div className="mb-1.5 text-[0.8rem] font-semibold text-ink-2">
                {MEMORY_KIND_LABELS[g.kind]}（{g.items.length}）
              </div>
              <div className="space-y-1.5">
                {g.items.map((m, i) => (
                  <StaggerItem key={m.id} index={i} cap={12} gap={0.04}>
                    <MemoryRow memory={m} archived={showArchived} onAction={runAction} />
                  </StaggerItem>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
