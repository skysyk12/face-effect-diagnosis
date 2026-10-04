"use client";

/**
 * 动效原语层：业务组件不直接碰 motion API，统一从这里取。
 * 弹簧质感对标 Apple：入场柔和回弹、按压干脆 Q 弹。
 * reducedMotion="user" 由 app/providers.tsx 的 MotionConfig 全局兜底。
 */
import { motion, useSpring, useTransform } from "motion/react";
import { useEffect, type ReactNode } from "react";

/* ---------- 弹簧预设 ---------- */
export const springSoft = { type: "spring", stiffness: 170, damping: 22 } as const;
export const springSnappy = { type: "spring", stiffness: 400, damping: 30 } as const;
export const springBouncy = { type: "spring", stiffness: 260, damping: 20 } as const;

/** 长列表交错延迟封顶：第 N>10 项不再更晚，避免尾部干等 */
const capIndex = (i: number, cap = 10) => Math.min(i, cap);

/* ---------- 入场：淡入上移 ---------- */
export function FadeUp({
  children,
  className,
  delay = 0,
  y = 24,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...springSoft, delay }}
    >
      {children}
    </motion.div>
  );
}

/* ---------- 列表交错 ---------- */
export function Stagger({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  className,
  index = 0,
  gap = 0.06,
  cap = 10,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
  gap?: number;
  /** 延迟封顶项数（照片网格 12、chip 云 15） */
  cap?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springBouncy, delay: capIndex(index, cap) * gap }}
    >
      {children}
    </motion.div>
  );
}

/* ---------- 可按压：hover 微抬 + 按压 Q 弹（包卡片/药丸等可点区域） ---------- */
export function Pressable({
  children,
  className,
  scale = 0.95,
  hoverScale = 1.02,
  onClick,
  disabled = false,
  title,
}: {
  children: ReactNode;
  className?: string;
  scale?: number;
  hoverScale?: number;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <motion.div
      className={className}
      title={title}
      onClick={disabled ? undefined : onClick}
      whileHover={!disabled && hoverScale !== 1 ? { scale: hoverScale } : undefined}
      whileTap={disabled ? undefined : { scale }}
      transition={springSnappy}
    >
      {children}
    </motion.div>
  );
}

/* ---------- 悬浮浮起（hover 上移 + 配合 hover:shadow-lift 类） ---------- */
export function Lift({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      whileHover={{ y: -3 }}
      transition={springSnappy}
    >
      {children}
    </motion.div>
  );
}

/* ---------- 弹入标记（勾选 icon 等，scale 0→1 弹性） ---------- */
export function PopIn({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.span
      className={className}
      style={{ display: "inline-flex" }}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={springBouncy}
    >
      {children}
    </motion.span>
  );
}

/* ---------- 数字滚动（统计卡） ---------- */
export function AnimatedNumber({
  value,
  format = (v: number) => String(Math.round(v)),
  className,
}: {
  value: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const spring = useSpring(0, { stiffness: 90, damping: 22 });
  const text = useTransform(spring, (v) => format(v));
  useEffect(() => {
    spring.set(value);
  }, [value, spring]);
  return <motion.span className={className}>{text}</motion.span>;
}

/* ---------- 滚动触发淡入（洞察页图表区块） ---------- */
export function InView({
  children,
  className,
  y = 20,
}: {
  children: ReactNode;
  className?: string;
  y?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={springSoft}
    >
      {children}
    </motion.div>
  );
}
