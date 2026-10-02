"use client";

import { useState } from "react";
import { ChevronDown, Cpu } from "lucide-react";
import { useModel } from "@/components/ui/ModelProvider";
import ModelSelector from "@/components/ui/ModelSelector";

/** 对话页 header 的模型选择弹层（glass 下拉，点击外部关闭）。 */
export default function ModelMenu() {
  const { selection } = useModel();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="模型选择"
        className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink-2 transition-colors hover:text-ink"
      >
        <Cpu size={13} className="text-accent" />
        {selection ? `${selection.provider} · ${selection.model}` : "选择模型"}
        <ChevronDown
          size={13}
          className={open ? "rotate-180 transition-transform" : "transition-transform"}
        />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="glass rounded-card absolute right-0 top-full z-50 mt-2 w-64 p-4 shadow-pop">
            <ModelSelector />
          </div>
        </>
      )}
    </div>
  );
}
