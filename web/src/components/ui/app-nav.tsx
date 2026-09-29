"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageSquare,
  BarChart3,
  Droplets,
  CircleUserRound,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";

/** 导航配置单一数据源：桌面玻璃侧栏 + 移动底部 tab bar 共用。 */
const NAV_ITEMS = [
  { label: "对话", href: "/", icon: MessageSquare },
  { label: "洞察", href: "/insights", icon: BarChart3 },
  { label: "护肤", href: "/routine", icon: Droplets },
  { label: "我的", href: "/profile", icon: CircleUserRound },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export default function AppNav() {
  const pathname = usePathname();

  return (
    <>
      {/* ===== 桌面：玻璃侧栏 ===== */}
      <aside className="glass sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line px-4 py-6 md:flex">
        <Link href="/" className="flex items-center gap-2.5 px-1">
          <span
            className="grid h-9 w-9 place-items-center rounded-xl text-white"
            style={{ background: "var(--grad-accent)", boxShadow: "var(--glow-soft)" }}
          >
            <Sparkles size={18} />
          </span>
          <span>
            <span className="block text-[1.05rem] font-semibold leading-tight tracking-tight">
              Lumina
            </span>
            <span className="block text-[0.68rem] text-ink-3">AI 护肤助手</span>
          </span>
        </Link>

        <nav aria-label="主导航" className="mt-4 flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                style={
                  active
                    ? { background: "var(--grad-accent)", boxShadow: "var(--glow-soft)" }
                    : undefined
                }
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-xl px-3 text-[0.9rem] transition-all duration-200",
                  active
                    ? "font-medium text-accent-ink"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                <Icon size={17} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-2xl bg-accent-soft p-3 text-[0.75rem] leading-relaxed text-ink-2">
          💡 把自拍拖进对话框，AI 会帮你分析皮肤状态
        </div>
      </aside>

      {/* ===== 移动端：底部玻璃 tab bar ===== */}
      <nav
        aria-label="主导航"
        className="glass fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-line px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 py-2 text-[0.68rem] transition-colors",
                active ? "font-medium text-accent" : "text-ink-3"
              )}
            >
              <Icon size={20} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
