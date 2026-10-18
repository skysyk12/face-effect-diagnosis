"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { PanelLeft } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { springSnappy } from "@/lib/motion";
import SessionList from "./SessionList";
import MessageList from "./MessageList";
import Composer from "./Composer";
import ModelMenu from "./ModelMenu";
import EmptyHero from "./EmptyHero";
import { useConversations } from "./hooks/useConversations";
import { useChatSession } from "./hooks/useChatSession";
import { usePhotoUpload } from "./hooks/usePhotoUpload";
import { useSyncInbox } from "./hooks/useSyncInbox";

/**
 * Chat as the app's core screen: the agent conversation with visible tool
 * activity, inline data cards for what the agent wrote, and photo
 * attachments riding along with messages. 组装层——状态逻辑在 hooks/ 里。
 */
export default function ChatPage() {
  const { conversations, refresh: refreshConversations } = useConversations();
  const session = useChatSession(conversations, refreshConversations);
  const photos = usePhotoUpload(session.setError);
  const sync = useSyncInbox();
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessionsCollapsed, setSessionsCollapsed] = useState(false);

  // 记住桌面会话列的折叠偏好
  useEffect(() => {
    try {
      if (localStorage.getItem("lumina.chat.sessionsCollapsed") === "1") {
        setSessionsCollapsed(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSessions = () => {
    setSessionsCollapsed((v) => {
      try {
        localStorage.setItem("lumina.chat.sessionsCollapsed", v ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  const handleSend = (text: string) => {
    if (session.sending || photos.uploading) return;
    const photoIds = photos.pendingPhotos.map((p) => p.id);
    photos.clear();
    void session.send(text, photoIds);
  };

  const sessionListProps = {
    conversations,
    activeId: session.activeId,
    onSelect: (id: number) => {
      session.loadConversation(id);
      setSessionsOpen(false);
    },
    onNew: () => {
      void session.newConversation();
      setSessionsOpen(false);
    },
    onDelete: session.deleteConversation,
  };

  const activeTitle =
    conversations?.find((c) => c.id === session.activeId)?.title ?? "新对话";

  // 空会话（且不在发送中）→ 大字问候空态，点快捷卡直接发出首条消息
  const showEmpty =
    session.messages !== null && session.messages.length === 0 && !session.sending;

  return (
    <div className="flex h-full min-h-0">
      {/* 会话列（桌面，可折叠为 0 宽） */}
      <motion.div
        initial={false}
        animate={{ width: sessionsCollapsed ? 0 : 224 }}
        transition={springSnappy}
        data-sessions-panel
        className="hidden shrink-0 overflow-hidden md:block"
      >
        <div className="h-full w-56 border-r border-line">
          <SessionList {...sessionListProps} />
        </div>
      </motion.div>

      {/* 会话抽屉（移动端，同一组件实例） */}
      <Dialog open={sessionsOpen} onClose={() => setSessionsOpen(false)} title="会话">
        <div className="-mx-2 max-h-[60vh]">
          <SessionList {...sessionListProps} />
        </div>
      </Dialog>

      {/* 聊天列 */}
      <div className="flex h-full min-w-0 flex-1 flex-col">
        {/* Header */}
        <div className="glass flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 md:px-6">
          <button
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-ink-2 hover:bg-surface-2 md:hidden"
            onClick={() => setSessionsOpen(true)}
            title="会话列表"
          >
            <PanelLeft size={17} />
          </button>
          {/* 桌面：收起/展开会话列 */}
          <button
            className="hidden h-8 w-8 cursor-pointer place-items-center rounded-lg text-ink-2 hover:bg-surface-2 md:grid"
            onClick={toggleSessions}
            aria-expanded={!sessionsCollapsed}
            aria-label={sessionsCollapsed ? "展开会话列表" : "收起会话列表"}
            title={sessionsCollapsed ? "展开会话列表" : "收起会话列表"}
          >
            <PanelLeft size={17} />
          </button>
          <div className="truncate text-[15px] font-medium">{activeTitle}</div>
          <div className="ml-auto">
            <ModelMenu />
          </div>
        </div>

        {/* 收件箱同步通知 */}
        {sync.notes.length > 0 && (
          <div className="space-y-1.5 px-4 pt-3 md:px-6">
            {sync.notes.map((m, i) => (
              <div
                key={i}
                className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2 text-sm ${
                  m.error ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
                }`}
              >
                <span>{m.text}</span>
                <button
                  className="cursor-pointer text-xs opacity-60 hover:opacity-100"
                  onClick={() => sync.dismiss(i)}
                >
                  关闭
                </button>
              </div>
            ))}
          </div>
        )}

        {showEmpty ? (
          <EmptyHero onPick={handleSend} />
        ) : (
          <MessageList
            messages={session.messages}
            sending={session.sending}
            error={session.error}
            onDismissError={() => session.setError(null)}
            live={{ events: session.liveEvents, streamingText: session.liveText }}
          />
        )}

        <Composer
          onSend={handleSend}
          onFiles={photos.addFiles}
          disabled={session.sending || photos.uploading}
          uploading={photos.uploading}
          pendingPhotos={photos.pendingPhotos}
          onRemovePhoto={photos.remove}
        />
      </div>
    </div>
  );
}
