"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { invalidate } from "@/lib/api/hooks";
import type { Conversation, StoredAgentMessage } from "@/lib/agent/types";
import { useModel } from "@/components/ui/ModelProvider";
import { convertHeicIfNeeded } from "@/lib/heic";
import SessionList from "./SessionList";
import MessageList from "./MessageList";
import Composer from "./Composer";

/**
 * Chat as the app's core screen: the agent conversation with visible tool
 * activity, inline data cards for what the agent wrote, and photo
 * attachments riding along with messages.
 */
export default function ChatPage() {
  const { selection } = useModel();

  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<StoredAgentMessage[] | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingPhotos, setPendingPhotos] = useState<
    { id: number; url: string; name: string }[]
  >([]);
  const [uploading, setUploading] = useState(false);

  const [syncNotes, setSyncNotes] = useState<{ text: string; error: boolean }[]>([]);
  const [sessionsOpen, setSessionsOpen] = useState(false);

  const conversationsRef = useRef<{ conversations: Conversation[] } | undefined>(undefined);
  const [conversations, setConversations] = useState<Conversation[] | null>(null);

  const refreshConversations = useCallback(() => {
    api
      .listConversations()
      .then((d) => {
        conversationsRef.current = d;
        setConversations(d.conversations);
      })
      .catch(() => setConversations([]));
  }, []);

  useEffect(refreshConversations, [refreshConversations]);

  const loadConversation = useCallback((id: number) => {
    setActiveId(id);
    setMessages(null);
    setError(null);
    api
      .getConversation(id)
      .then((d) => setMessages(d.messages))
      .catch((e: unknown) => {
        setMessages([]);
        setError(e instanceof Error ? e.message : "加载会话失败");
      });
  }, []);

  // auto-open the most recent conversation on first load
  useEffect(() => {
    if (activeId === null && conversations && conversations.length > 0) {
      loadConversation(conversations[0].id);
    }
  }, [conversations, activeId, loadConversation]);

  // best-effort inbox sync (iCloud sleep data) on mount
  useEffect(() => {
    api
      .syncInbox()
      .then((d) => {
        if (d.messages?.length) setSyncNotes(d.messages);
      })
      .catch(() => {});
  }, []);

  async function newConversation(): Promise<number> {
    const { conversation } = await api.createConversation();
    refreshConversations();
    setActiveId(conversation.id);
    setMessages([]);
    setError(null);
    return conversation.id;
  }

  async function handleSend(text: string) {
    if (sending || uploading) return;
    const photoIds = pendingPhotos.map((p) => p.id);

    setSending(true);
    setError(null);
    setPendingPhotos([]);
    // optimistic user bubble
    setMessages((prev) => [
      ...(prev ?? []),
      {
        id: -Date.now(),
        conversationId: activeId ?? -1,
        role: "user",
        content: text,
        photoIds: photoIds.length ? photoIds : undefined,
        createdAt: "",
      },
    ]);

    try {
      const conversationId =
        activeId ?? (await newConversation());
      await api.sendMessage(conversationId, {
        text,
        photoIds: photoIds.length ? photoIds : undefined,
        provider: selection?.provider,
        model: selection?.model,
      });
      // reload the full history (includes tool messages) and refresh data views
      const d = await api.getConversation(conversationId);
      setMessages(d.messages);
      invalidate("logs");
      invalidate("archive");
      for (const days of [7, 30, 90, 365]) invalidate(`insights:${days}`);
      refreshConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "发送失败，请重试");
    } finally {
      setSending(false);
    }
  }

  async function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const converted: File[] = [];
      for (const f of files) converted.push(await convertHeicIfNeeded(f));
      const { photos, errors } = await api.uploadPhotos(converted);
      if (photos.length) {
        setPendingPhotos((prev) => [
          ...prev,
          ...photos.map((p) => ({ id: p.id, url: p.url, name: p.file })),
        ]);
      }
      if (errors.length) {
        setError(`上传失败：${errors.map((e) => e.file).join(", ")}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteConversation(id: number) {
    await api.deleteConversation(id).catch(() => {});
    if (activeId === id) {
      setActiveId(null);
      setMessages(null);
    }
    refreshConversations();
  }

  return (
    <div className="h-full flex min-h-0">
      {/* Sessions column (desktop) */}
      <SessionList
        conversations={conversations}
        activeId={activeId}
        className="hidden md:flex w-52 shrink-0 border-r border-[var(--lumina-border)]"
        onSelect={(id) => {
          loadConversation(id);
          setSessionsOpen(false);
        }}
        onNew={async () => {
          await newConversation();
          setSessionsOpen(false);
        }}
        onDelete={handleDeleteConversation}
      />

      {/* Chat column */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 md:px-6 h-14 border-b border-[var(--lumina-border)] shrink-0">
          <button
            className="md:hidden text-sm px-2 h-8 rounded-lg bg-black/[0.04]"
            onClick={() => setSessionsOpen((v) => !v)}
          >
            ☰ 会话
          </button>
          <div className="font-medium text-[15px] truncate">
            {conversations?.find((c) => c.id === activeId)?.title ?? "新对话"}
          </div>
          <div className="ml-auto text-xs text-[var(--lumina-text-tertiary)]">
            {selection ? `${selection.provider} · ${selection.model}` : ""}
          </div>
        </div>

        {/* Sessions dropdown (mobile) */}
        {sessionsOpen && (
          <SessionList
            conversations={conversations}
            activeId={activeId}
            className="md:hidden border-b border-[var(--lumina-border)] max-h-64 overflow-y-auto"
            onSelect={(id) => {
              loadConversation(id);
              setSessionsOpen(false);
            }}
            onNew={async () => {
              await newConversation();
              setSessionsOpen(false);
            }}
            onDelete={handleDeleteConversation}
          />
        )}

        {/* Inbox sync notifications */}
        {syncNotes.length > 0 && (
          <div className="px-4 md:px-6 pt-3 space-y-1.5">
            {syncNotes.map((m, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-3 px-4 py-2 rounded-xl text-sm ${
                  m.error
                    ? "bg-[var(--lumina-red-soft)] text-[var(--lumina-red)]"
                    : "bg-[var(--lumina-green-soft)] text-[var(--lumina-green)]"
                }`}
              >
                <span>
                  {m.error ? "⚠️ " : "✅ "}
                  {m.text}
                </span>
                <button
                  className="text-xs opacity-60 hover:opacity-100"
                  onClick={() => setSyncNotes((prev) => prev.filter((_, j) => j !== i))}
                >
                  关闭
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Messages */}
        <MessageList
          messages={messages}
          sending={sending}
          error={error}
          onDismissError={() => setError(null)}
        />

        {/* Composer */}
        <Composer
          onSend={handleSend}
          onFiles={handleFiles}
          disabled={sending || uploading}
          uploading={uploading}
          pendingPhotos={pendingPhotos}
          onRemovePhoto={(id) =>
            setPendingPhotos((prev) => prev.filter((p) => p.id !== id))
          }
        />
      </div>
    </div>
  );
}
