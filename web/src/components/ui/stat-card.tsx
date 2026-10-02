import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AnimatedNumber } from "@/lib/motion";
import { Card, CardHeader, CardSubtitle, CardValue } from "./card";

/** 统计卡：label / value（number 时数字滚动）/ subtitle（或自定义 trend 槽）/ 可选图标。 */
export function StatCard({
  label,
  value,
  subtitle,
  icon,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <Card hoverable className={cn("p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <CardHeader>{label}</CardHeader>
        {icon ? <span className="text-ink-3">{icon}</span> : null}
      </div>
      <CardValue className="mt-2">
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </CardValue>
      {subtitle ? <CardSubtitle className="mt-1">{subtitle}</CardSubtitle> : null}
    </Card>
  );
}
