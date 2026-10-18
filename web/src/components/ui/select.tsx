"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { springSnappy } from "@/lib/motion";

/**
 * 自定义下拉选择 —— 替代原生 <select>（其展开列表是 OS 渲染，无法
 * 遵循设计系统）。触发器沿用 Input 外观，面板用弹簧动效 + 选中对勾。
 */

export interface SelectOption {
  value: string;
  label: string;
}

export function Select({
  value,
  onChange,
  options,
  className,
  placeholder = "请选择…",
  ariaLabel,
  size = "md",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** 触发器宽度等布局类 */
  className?: string;
  placeholder?: string;
  ariaLabel?: string;
  /** sm 用于紧凑行（h-9 rounded-xl），与 h-9 的输入框/按钮对齐 */
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 border border-line bg-surface text-left text-ink outline-none transition-shadow",
          size === "sm" ? "h-9 rounded-xl px-2.5 text-sm" : "h-11 rounded-2xl px-3 text-[0.95rem]",
          open &&
            (size === "sm"
              ? "border-accent shadow-[0_0_0_3px_var(--accent-soft)]"
              : "border-accent shadow-[0_0_0_4px_var(--accent-soft)]"),
        )}
      >
        <span className={cn("truncate", !selected && "text-ink-3")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          size={16}
          className={cn("shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={springSnappy}
            className="absolute left-0 top-full z-50 mt-2 max-h-64 w-full min-w-44 overflow-auto rounded-2xl border border-line bg-surface p-1.5 shadow-pop"
          >
            {options.map((o) => {
              const active = o.value === value;
              return (
                <li key={o.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[0.9rem] text-ink transition-colors hover:bg-surface-2",
                      active && "font-medium text-accent",
                    )}
                  >
                    <span className="truncate">{o.label}</span>
                    {active && <Check size={15} className="shrink-0" />}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
