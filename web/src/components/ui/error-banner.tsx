"use client";

import { X, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

/** 错误条：统一 `e instanceof Error ? e.message : 兜底` 的展示（吸收 ≥6 处重复）。 */
export function ErrorBanner({
  message,
  onDismiss,
  className,
}: {
  message: string;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-center gap-2 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger",
        className
      )}
    >
      <TriangleAlert size={16} className="shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {onDismiss ? (
        <button
          onClick={onDismiss}
          aria-label="关闭"
          className="shrink-0 cursor-pointer rounded-full p-0.5 transition-colors hover:bg-[color-mix(in_srgb,var(--danger)_15%,transparent)]"
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  );
}

/** 统一错误文案提取：`e instanceof Error ? e.message : fallback`。 */
export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}
