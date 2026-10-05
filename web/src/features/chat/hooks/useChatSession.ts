"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { invalidateAfterAgentWrite } from "@/lib/api/keys";
import type { Conversation, StoredAgentMessage, TurnEvent } from "@/lib/agent/types";
import { useModel } from "@/components/ui/ModelProvider";
import { errorMessage } from "@/components/ui/error-banner";

/**
 * 聊天会话核心：消息加载 + 发送回合。
 * 数据流红线（勿改语义）：乐观 user 气泡（负数 id）→ 必要时新建会话 →
 * sendMessageStream（SSE：liveEvents/liveText 实时渲染）→ done 后
 * getConversation 全量重拉 → 失效 5 键 + 刷新列表。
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
  // 流式进行中的实时状态：工具活动事件 + 逐字文本（done 后清空，以重拉历史为准）
  const [liveEvents, setLiveEvents] = useState<TurnEvent[]>([]);
  const [liveText, setLiveText] = useState("");

  const loadConversation = useCallback((id: number) => {
    setActiveId(id);
    setMessages(null);
    setError(null);
    setLiveEvents([]);
    setLiveText("");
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
      setLiveEvents([]);
      setLiveText("");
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
        await api.sendMessageStream(
          conversationId,
          {
            text,
            photoIds: photoIds.length ? photoIds : undefined,
            provider: selection?.provider,
            model: selection?.model,
          },
          (e) => {
            if (e.type === "assistant_delta") {
              setLiveText((t) => t + (e.delta ?? ""));
            } else if (e.type !== "done") {
              setLiveEvents((prev) => [...prev, e]);
            }
          }
        );
        // done：reload the full history (includes tool messages) and refresh data views
        const d = await api.getConversation(conversationId);
        setMessages(d.messages);
        invalidateAfterAgentWrite();
        refreshConversations();
        // 首轮回合后自动生成标题（路由幂等：仅在仍为"新对话"时生成）
        const needTitle =
          !activeId ||
          conversations?.find((c) => c.id === conversationId)?.title === "新对话";
        if (needTitle) {
          void api
            .generateTitle(conversationId, {
              provider: selection?.provider,
              model: selection?.model,
            })
            .then((r) => {
              if (r.generated) refreshConversations();
            })
            .catch(() => {});
        }
      } catch (e) {
        setError(errorMessage(e, "发送失败，请重试"));
      } finally {
        setSending(false);
        setLiveEvents([]);
        setLiveText("");
      }
    },
    [activeId, conversations, newConversation, refreshConversations, selection]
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
    liveEvents,
    liveText,
    loadConversation,
    newConversation,
    send,
    deleteConversation,
  };
}
