"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { invalidateAfterAgentWrite } from "@/lib/api/keys";
import type { Conversation, StoredAgentMessage } from "@/lib/agent/types";
import { useModel } from "@/components/ui/ModelProvider";
import { errorMessage } from "@/components/ui/error-banner";

/**
 * 聊天会话核心：消息加载 + 发送回合。
 * 数据流红线（勿改语义）：乐观 user 气泡（负数 id）→ 必要时新建会话 →
 * sendMessage（带 provider/model）→ getConversation 全量重拉 → 失效 5 键 + 刷新列表。
 * 失败无回滚：乐观气泡留在原地，仅显示错误条。
 */
export function useChatSession(
  conversations: Conversation[] | null,
  refreshConversations: () => void
) {
  const { selection } = useModel();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<StoredAgentMessage[] | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversation = useCallback((id: number) => {
    setActiveId(id);
    setMessages(null);
    setError(null);
    api
      .getConversation(id)
      .then((d) => setMessages(d.messages))
      .catch((e: unknown) => {
        setMessages([]);
        setError(errorMessage(e, "加载会话失败"));
      });
  }, []);

  // auto-open the most recent conversation on first load
  useEffect(() => {
    if (activeId === null && conversations && conversations.length > 0) {
      loadConversation(conversations[0].id);
    }
  }, [conversations, activeId, loadConversation]);

  const newConversation = useCallback(async (): Promise<number> => {
    const { conversation } = await api.createConversation();
    refreshConversations();
    setActiveId(conversation.id);
    setMessages([]);
    setError(null);
    return conversation.id;
  }, [refreshConversations]);

  const send = useCallback(
    async (text: string, photoIds: number[]) => {
      setSending(true);
      setError(null);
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
        const conversationId = activeId ?? (await newConversation());
        await api.sendMessage(conversationId, {
          text,
          photoIds: photoIds.length ? photoIds : undefined,
          provider: selection?.provider,
          model: selection?.model,
        });
        // reload the full history (includes tool messages) and refresh data views
        const d = await api.getConversation(conversationId);
        setMessages(d.messages);
        invalidateAfterAgentWrite();
        refreshConversations();
      } catch (e) {
        setError(errorMessage(e, "发送失败，请重试"));
      } finally {
        setSending(false);
      }
    },
    [activeId, newConversation, refreshConversations, selection]
  );

  const deleteConversation = useCallback(
    async (id: number) => {
      await api.deleteConversation(id).catch(() => {});
      setActiveId((cur) => {
        if (cur === id) {
          setMessages(null);
          return null;
        }
        return cur;
      });
      refreshConversations();
    },
    [refreshConversations]
  );

  return {
    activeId,
    messages,
    sending,
    error,
    setError,
    loadConversation,
    newConversation,
    send,
    deleteConversation,
  };
}
