import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Card } from "./card";

/** 空态：图标 + 标题 + 引导文案 + 可选 CTA（吸收三处重复模式）。 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("px-4 py-12 text-center", className)}>
      {icon ? (
        <div className="mx-auto mb-3 flex justify-center text-ink-3">{icon}</div>
      ) : null}
      <div className="font-medium">{title}</div>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-3">{description}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </Card>
  );
}
