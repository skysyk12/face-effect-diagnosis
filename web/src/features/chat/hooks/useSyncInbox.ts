"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";

export interface SyncNote {
  text: string;
  error: boolean;
}

/** 挂载时 best-effort 同步 iCloud 收件箱（睡眠数据），失败静默。 */
export function useSyncInbox() {
  const [notes, setNotes] = useState<SyncNote[]>([]);

  useEffect(() => {
    api
      .syncInbox()
      .then((d) => {
        if (d.messages?.length) setNotes(d.messages);
      })
      .catch(() => {});
  }, []);

  const dismiss = useCallback((index: number) => {
    setNotes((prev) => prev.filter((_, i) => i !== index));
  }, []);

  return { notes, dismiss };
}
