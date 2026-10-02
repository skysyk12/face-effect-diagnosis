"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { springSoft } from "@/lib/motion";
import { Button } from "./button";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

const enterAnim = { opacity: 1, y: 0, scale: 1 };
const exitAnim = { opacity: 0, y: 8, scale: 0.97 };

/**
 * 原生 <dialog> 封装：top-layer 渲染、Esc/遮罩关闭。
 * 退出动画时序：open→false 不立即 close，先置 closing 播退出动画，
 * 动画结束（或 240ms 兜底）后才真正 el.close()。
 */
export function Dialog({ open, onClose, title, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  const finishClose = useCallback(() => {
    const el = ref.current;
    if (el?.open) el.close();
    setClosing(false);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setClosing(false);
      el.showModal();
    } else if (!open && el.open && !closing) {
      setClosing(true);
    }
  }, [open, closing]);

  // 退出动画兜底（onAnimationComplete 未触发时也能关）
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(finishClose, 240);
    return () => clearTimeout(t);
  }, [closing, finishClose]);

  return (
    <dialog
      ref={ref}
      className={cn("ui-dialog", closing && "ui-dialog--closing")}
      onClose={onClose}
      onCancel={(e) => {
        // Esc 也走退出动画流（原生 cancel 后会立即 close，须拦截）
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open || closing ? (
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={closing ? exitAnim : enterAnim}
          transition={closing ? { duration: 0.18, ease: "easeOut" } : springSoft}
          onAnimationComplete={() => {
            if (closing) finishClose();
          }}
          className={cn(
            "rounded-3xl border border-line bg-surface shadow-pop w-[min(32rem,calc(100vw-2rem))] max-h-[85vh] overflow-y-auto p-6",
            className
          )}
        >
          {title ? (
            <h2 className="mb-4 text-lg font-semibold tracking-tight">{title}</h2>
          ) : null}
          {children}
        </motion.div>
      ) : null}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 确认弹窗，替代 window.confirm。 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认",
  danger,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} title={title} className="w-[min(24rem,calc(100vw-2rem))]">
      {description ? <p className="mb-5 text-sm text-ink-2">{description}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
