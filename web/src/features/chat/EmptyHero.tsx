"use client";

import { FadeUp, Lift, Pressable, StaggerItem } from "@/lib/motion";

/**
 * 对话页空态：Apple 风大字问候 + 快捷提问白卡。
 * 点击卡片直接把预设问句作为首条消息发出。
 */
const QUICK_PROMPTS = [
  {
    emoji: "📝",
    title: "记录今天",
    desc: "泛红、痘痘、睡眠一句话",
    text: "今天泛红 4，痘痘 2 个，昨晚睡了 6.5 小时",
  },
  {
    emoji: "📈",
    title: "看趋势",
    desc: "最近两周的皮肤变化",
    text: "最近两周我的皮肤趋势怎么样？",
  },
  {
    emoji: "🧴",
    title: "护肤建议",
    desc: "基于最近的记录给建议",
    text: "根据我最近的皮肤状态，给我一些护肤建议",
  },
  {
    emoji: "🆘",
    title: "突发求助",
    desc: "新冒痘了怎么办",
    text: "下巴新长了 2 颗痘，怎么办？",
  },
] as const;

export default function EmptyHero({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-8">
      <div className="w-full max-w-xl">
        <FadeUp>
          <p className="text-[0.95rem] text-ink-2">你好，我是 Lumina ✨</p>
          <h1 className="mt-2 text-[1.9rem] font-bold leading-[1.25] tracking-[-0.025em]">
            今天皮肤怎么样？
          </h1>
          <p className="mt-3 text-[0.9rem] leading-relaxed text-ink-3">
            一句话记录今天的状态，或把照片拖进输入框让我分析（需多模态模型）。
          </p>
        </FadeUp>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {QUICK_PROMPTS.map((q, i) => (
            <StaggerItem key={q.title} index={i + 1}>
              <Lift className="h-full">
                <Pressable className="h-full" onClick={() => onPick(q.text)}>
                  <div className="flex h-full cursor-pointer flex-col gap-1 rounded-card border border-card-border bg-surface p-4 text-left shadow-card transition-shadow duration-200 hover:shadow-lift">
                    <span className="text-xl leading-none">{q.emoji}</span>
                    <span className="mt-1 text-[0.9rem] font-medium">{q.title}</span>
                    <span className="text-[0.78rem] text-ink-3">{q.desc}</span>
                  </div>
                </Pressable>
              </Lift>
            </StaggerItem>
          ))}
        </div>
      </div>
    </div>
  );
}
