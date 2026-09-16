"use client";

import { useRef, useState } from "react";

interface PendingPhoto {
  id: number;
  url: string;
  name: string;
}

interface Props {
  onSend: (text: string) => void;
  onFiles: (files: FileList | File[]) => void;
  disabled: boolean;
  uploading: boolean;
  pendingPhotos: PendingPhoto[];
  onRemovePhoto: (id: number) => void;
}

export default function Composer({
  onSend,
  onFiles,
  disabled,
  uploading,
  pendingPhotos,
  onRemovePhoto,
}: Props) {
  const [input, setInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function send() {
    const text = input.trim();
    if (!text || disabled) return;
    setInput("");
    onSend(text);
  }

  return (
    <div className="shrink-0 border-t border-[var(--lumina-border)] px-4 md:px-6 py-3 bg-white/50">
      <div className="max-w-3xl mx-auto">
        {/* pending photo attachments */}
        {pendingPhotos.length > 0 && (
          <div className="flex gap-2 flex-wrap mb-2">
            {pendingPhotos.map((p) => (
              <div key={p.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={p.name}
                  className="w-16 h-16 rounded-xl object-cover border border-[var(--lumina-border)]"
                />
                <button
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black/70 text-white text-[0.65rem] leading-none"
                  onClick={() => onRemovePhoto(p.id)}
                  title="移除"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div
          className={`flex gap-2 items-end rounded-2xl border bg-white p-2 transition-colors ${
            dragOver ? "border-[var(--lumina-blue)]" : "border-[var(--lumina-border)]"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/jpg,image/webp,image/heic,image/heif,.heic,.heif"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) onFiles(e.target.files);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          />
          <button
            className="shrink-0 w-10 h-10 rounded-xl hover:bg-black/[0.04] text-lg disabled:opacity-40"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || uploading}
            title="附加照片"
          >
            {uploading ? "⏳" : "📷"}
          </button>
          <textarea
            className="flex-1 resize-none bg-transparent outline-none text-[15px] leading-relaxed py-2 max-h-40 placeholder:text-[var(--lumina-text-tertiary)]"
            placeholder="记录今天的状态，或问我任何问题…（Enter 发送，Shift+Enter 换行）"
            rows={1}
            value={input}
            disabled={disabled}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            className="shrink-0 lumina-btn-primary w-10 h-10 !rounded-xl text-base disabled:opacity-40"
            onClick={send}
            disabled={disabled || !input.trim()}
            title="发送"
          >
            ↑
          </button>
        </div>
        <div className="text-[0.68rem] text-[var(--lumina-text-tertiary)] mt-1.5 text-center">
          照片可直接拖入输入框 · 纯文本模型无法看图，分析照片请切换多模态模型
        </div>
      </div>
    </div>
  );
}
