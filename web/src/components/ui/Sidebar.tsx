"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ModelSelector from "./ModelSelector";

const NAV_ITEMS = [
  { label: "对话", icon: "💬", href: "/" },
  { label: "时间线", icon: "📸", href: "/timeline" },
  { label: "洞察", icon: "📊", href: "/insights" },
  { label: "产品", icon: "🧴", href: "/products" },
  { label: "流程", icon: "✨", href: "/routine" },
  { label: "档案", icon: "🧾", href: "/profile" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 shrink-0 border-r border-[var(--lumina-border)] bg-white/60 backdrop-blur-xl px-4 py-6 flex flex-col gap-6 sticky top-0 h-screen">
      {/* Brand */}
      <div className="text-center pt-2">
        <div className="text-4xl mb-1">✨</div>
        <div className="text-[1.6rem] font-semibold tracking-[-0.02em] leading-tight">Lumina</div>
        <div className="text-sm text-[var(--lumina-text-tertiary)]">Your Skin, Elevated</div>
      </div>

      <div className="h-px bg-[var(--lumina-border)]" />

      {/* Navigation */}
      <nav className="space-y-1">
        <div className="text-[0.7rem] font-medium text-[var(--lumina-text-tertiary)] uppercase tracking-[0.1em] mb-2 px-2">
          导航
        </div>
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 h-10 rounded-xl text-[14px] transition-colors ${
                active
                  ? "bg-[var(--lumina-blue)] text-white font-medium"
                  : "text-[var(--lumina-text)] hover:bg-black/[0.04]"
              }`}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="h-px bg-[var(--lumina-border)]" />

      {/* Model selector */}
      <ModelSelector />

      <div className="mt-auto">
        <div className="rounded-2xl bg-[var(--lumina-tip-bg)] p-3">
          <p className="text-xs text-[var(--lumina-text-secondary)] m-0">
            <strong className="text-[var(--lumina-text)]">小提示</strong>
            <br />
            直接对话即可记录：&ldquo;今天泛红 4，痘 2 个&rdquo;
          </p>
        </div>
      </div>
    </aside>
  );
}
