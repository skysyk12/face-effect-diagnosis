"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  MessageSquare,
  BarChart3,
  Droplets,
  CircleUserRound,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { springSnappy } from "@/lib/motion";

/** 导航配置单一数据源：桌面侧栏 + 移动浮动胶囊底栏共用。 */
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
      {/* ===== 桌面：侧栏（active 实心 accent 药丸，layoutId 滑动） ===== */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line bg-surface px-4 py-6 md:flex">
        <Link href="/" className="flex items-center gap-2.5 px-1">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink">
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
                className={cn(
                  "relative flex h-10 items-center gap-2.5 rounded-xl px-3 text-[0.9rem] transition-colors duration-150",
                  active
                    ? "font-medium text-accent-ink"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-pill-desktop"
                    data-nav-pill="desktop"
                    className="absolute inset-0 rounded-xl bg-accent"
                    transition={springSnappy}
                  />
                ) : null}
                <span className="relative z-10 flex items-center gap-2.5">
                  <Icon size={17} />
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto rounded-card bg-accent-soft p-3 text-[0.75rem] leading-relaxed text-ink-2">
          💡 把自拍拖进对话框，AI 会帮你分析皮肤状态
        </div>
      </aside>

      {/* ===== 移动端：浮动胶囊底栏（active accent-soft 药丸，layoutId 滑动） ===== */}
      <nav
        aria-label="主导航"
        className="glass fixed inset-x-4 bottom-4 z-40 flex items-stretch justify-around rounded-full px-2 py-1.5 shadow-pop md:hidden"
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
                "relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[0.68rem] transition-colors duration-150",
                active ? "font-medium text-accent" : "text-ink-3"
              )}
            >
              {active ? (
                <motion.span
                  layoutId="nav-pill-mobile"
                  data-nav-pill="mobile"
                  className="absolute inset-0 rounded-full bg-accent-soft"
                  transition={springSnappy}
                />
              ) : null}
              <span className="relative z-10 flex flex-col items-center gap-0.5">
                <Icon size={20} />
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
