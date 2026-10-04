"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Cpu } from "lucide-react";
import { useModel } from "@/components/ui/ModelProvider";
import ModelSelector from "@/components/ui/ModelSelector";
import { springSnappy } from "@/lib/motion";

/** 对话页 header 的模型选择弹层（白卡下拉 + 弹簧进出场，点击外部关闭）。 */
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
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.14 } }}
              transition={springSnappy}
              className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right rounded-card border border-line bg-surface p-4 shadow-pop"
            >
              <ModelSelector />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
