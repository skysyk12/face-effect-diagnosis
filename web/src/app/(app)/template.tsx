"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

/**
 * 页面切换入场过渡：template 在 pathname 变化时重挂载（?tab= 不触发）。
 * 无 exit 动画——瞬间切走 + 弹簧入场，切换零延迟。
 * 类名 h-full min-h-0 flex flex-col 是 chat 页高度链的一部分，勿删。
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="flex h-full min-h-0 flex-col"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 170, damping: 24 }}
    >
      {children}
    </motion.div>
  );
}
