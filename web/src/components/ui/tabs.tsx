"use client";

import { useId, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { springSnappy } from "@/lib/motion";

export interface TabsProps<T extends string> {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** 分段胶囊切换。active 项由 layoutId 滑块承载，切换时滑块弹簧平移。 */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  className,
}: TabsProps<T>) {
  const id = useId();
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-line bg-surface-2 p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative cursor-pointer rounded-full px-4 py-1.5 text-[0.85rem] transition-colors duration-150",
              "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
              active ? "font-medium text-accent" : "text-ink-2 hover:text-ink"
            )}
          >
            {active ? (
              <motion.span
                layoutId={`tab-slider-${id}`}
                data-tab-slider=""
                className="absolute inset-0 rounded-full bg-surface shadow-sm"
                transition={springSnappy}
              />
            ) : null}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
