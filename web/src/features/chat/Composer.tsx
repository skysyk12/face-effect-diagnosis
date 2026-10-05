"use client";

import { useRef, useState } from "react";
import { ImagePlus, ArrowUp, X, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { Pressable } from "@/lib/motion";
import type { PendingPhoto } from "./hooks/usePhotoUpload";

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
    <div className="shrink-0 px-4 pb-4 pt-2 md:px-6">
      <div className="mx-auto max-w-3xl">
        {/* pending photo attachments */}
        {pendingPhotos.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingPhotos.map((p) => (
              <div key={p.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={p.name}
                  className="h-16 w-16 rounded-xl border border-line object-cover"
                />
                <button
                  className="absolute -right-1.5 -top-1.5 grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-black/70 text-white"
                  onClick={() => onRemovePhoto(p.id)}
                  title="移除"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 悬浮 glass 胶囊输入条 */}
        <div
          className={cn(
            "glass flex items-end gap-1.5 rounded-full p-2 transition-all duration-200",
            "focus-within:shadow-lift",
            dragOver && "border-accent shadow-lift"
          )}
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
            className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || uploading}
            title="附加照片"
          >
            {uploading ? <LoaderCircle size={18} className="animate-spin" /> : <ImagePlus size={18} />}
          </button>
          <textarea
            className="max-h-40 flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed outline-none placeholder:text-ink-3"
            placeholder="记录今天的状态，或问我任何问题…（Enter 发送，Shift+Enter 换行）"
            rows={1}
            value={input}
            disabled={disabled}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
                f.type.startsWith("image/")
              );
              if (files.length) {
                e.preventDefault();
                onFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <Pressable
            scale={0.88}
            hoverScale={1.06}
            disabled={disabled || !input.trim()}
            onClick={send}
            title="发送"
            className={cn(
              "grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-accent-ink",
              (disabled || !input.trim()) && "cursor-default opacity-40"
            )}
          >
            <ArrowUp size={18} strokeWidth={2.5} />
          </Pressable>
        </div>
        <div className="mt-1.5 text-center text-[0.68rem] text-ink-3">
          照片可拖入或粘贴到输入框 · 纯文本模型无法看图，分析照片请切换多模态模型
        </div>
      </div>
    </div>
  );
}
