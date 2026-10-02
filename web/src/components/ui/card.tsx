import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({
  className,
  hoverable,
  ...props
}: HTMLAttributes<HTMLDivElement> & { hoverable?: boolean }) {
  return (
    <div
      {...props}
      className={cn(
        "rounded-card border border-card-border bg-surface shadow-card",
        hoverable && "transition-shadow duration-200 hover:shadow-lift",
        className
      )}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={cn(
        "text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-ink-3",
        className
      )}
    />
  );
}

export function CardValue({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={cn("text-[2rem] font-semibold leading-[1.2]", className)}
    />
  );
}

export function CardSubtitle({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={cn("text-[0.78rem] text-ink-3", className)} />;
}

export function CardSection({
  title,
  children,
  className,
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-5", className)}>
      {title ? <CardHeader className="mb-3">{title}</CardHeader> : null}
      {children}
    </Card>
  );
}
