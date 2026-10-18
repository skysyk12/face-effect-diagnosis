"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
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

const COLLAPSED_KEY = "lumina.nav.collapsed";
const WIDTH_EXPANDED = 224; // w-56
const WIDTH_COLLAPSED = 72;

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
  const [collapsed, setCollapsed] = useState(false);

  // 记住用户的折叠偏好（挂载后读取，避免 SSR 水合不一致）
  useEffect(() => {
    try {
      if (localStorage.getItem(COLLAPSED_KEY) === "1") setCollapsed(true);
    } catch {
      /* 隐私模式等场景下不可写，忽略 */
    }
  }, []);

  const toggle = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, v ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  return (
    <>
      {/* ===== 桌面：侧栏（active 实心 accent 药丸，layoutId 滑动；点 logo 图标折叠为纯图标） ===== */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? WIDTH_COLLAPSED : WIDTH_EXPANDED }}
        transition={springSnappy}
        className="sticky top-0 hidden h-screen shrink-0 overflow-hidden border-r border-line bg-surface md:block"
      >
        <div
          className={cn(
            "flex h-full flex-col py-6",
            collapsed ? "items-center px-3" : "px-4",
          )}
        >
          {/* Logo：点 Sparkles 图标收起/展开侧栏 */}
          <div className={cn("flex items-center gap-2.5", !collapsed && "px-1")}>
            <button
              type="button"
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? "展开导航栏" : "收起导航栏"}
              title={collapsed ? "展开导航栏" : "收起导航栏"}
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-accent text-accent-ink transition-shadow hover:shadow-[0_0_0_4px_var(--accent-soft)]"
            >
              <Sparkles size={18} />
            </button>
            {!collapsed && (
              <Link href="/" className="whitespace-nowrap">
                <span className="block text-[1.05rem] font-semibold leading-tight tracking-tight">
                  Lumina
                </span>
                <span className="block text-[0.68rem] text-ink-3">AI 护肤助手</span>
              </Link>
            )}
          </div>

          <nav aria-label="主导航" className="mt-4 flex w-full flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "relative flex h-10 items-center rounded-xl text-[0.9rem] transition-colors duration-150",
                    collapsed ? "justify-center" : "gap-2.5 px-3",
                    active
                      ? "font-medium text-accent-ink"
                      : "text-ink-2 hover:bg-surface-2 hover:text-ink",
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
                  <span
                    className={cn(
                      "relative z-10 flex items-center whitespace-nowrap",
                      !collapsed && "gap-2.5",
                    )}
                  >
                    <Icon size={17} className="shrink-0" />
                    {!collapsed && item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {!collapsed && (
            <div className="mt-auto rounded-card bg-accent-soft p-3 text-[0.75rem] leading-relaxed text-ink-2">
              💡 把自拍拖进对话框，AI 会帮你分析皮肤状态
            </div>
          )}
        </div>
      </motion.aside>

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
