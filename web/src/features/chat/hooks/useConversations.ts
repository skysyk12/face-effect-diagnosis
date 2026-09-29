"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { Conversation } from "@/lib/agent/types";

/** 会话列表：加载 + 手动刷新（新建/删除/发送后调用 refresh）。 */
export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[] | null>(null);

  const refresh = useCallback(() => {
    api
      .listConversations()
      .then((d) => setConversations(d.conversations))
      .catch(() => setConversations([]));
  }, []);

  useEffect(refresh, [refresh]);

  return { conversations, refresh };
}
