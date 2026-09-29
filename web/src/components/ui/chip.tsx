import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  /** --cat-* 色板键（orange/red/magenta/danger/blue/green/purple/teal），缺省用 accent */
  color?: string;
}

export function Chip({ color, className, style, ...props }: ChipProps) {
  const c = color ? `var(--cat-${color})` : "var(--accent)";
  return (
    <span
      {...props}
      style={{
        background: `color-mix(in srgb, ${c} 12%, transparent)`,
        color: c,
        ...style,
      }}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.78rem] font-medium",
        className
      )}
    />
  );
}
