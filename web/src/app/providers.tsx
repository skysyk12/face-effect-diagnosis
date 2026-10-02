"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { springSoft } from "@/lib/motion";

/** 全局动效配置：reducedMotion="user" 跟随系统减弱动态效果设置。 */
export default function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={springSoft}>
      {children}
    </MotionConfig>
  );
}
