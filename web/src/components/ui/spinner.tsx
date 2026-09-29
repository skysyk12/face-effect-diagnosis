import { cn } from "@/lib/cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="加载中"
      className={cn(
        "h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent",
        className
      )}
    />
  );
}
