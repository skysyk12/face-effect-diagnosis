import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "icon";

const sizeClasses: Record<Size, string> = {
  sm: "h-8 px-3 text-[0.82rem] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  icon: "h-9 w-9 justify-center",
};

const variantClasses: Record<Variant, string> = {
  primary:
    "text-accent-ink font-medium hover:brightness-[1.06] hover:shadow-[var(--glow-soft)]",
  secondary:
    "border border-line bg-surface text-ink hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  danger: "bg-danger-soft text-danger font-medium hover:brightness-[1.03]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  style,
  ...props
}: ButtonProps) {
  const mergedStyle: CSSProperties | undefined =
    variant === "primary"
      ? { background: "var(--grad-accent)", ...style }
      : style;
  return (
    <button
      {...props}
      style={mergedStyle}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center rounded-full transition-all duration-200",
        "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none disabled:hover:brightness-100",
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
    />
  );
}
