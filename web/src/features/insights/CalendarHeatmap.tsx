"use client";

import type { InsightsPayload } from "@/types";
import { Card } from "@/components/ui/card";

/**
 * Calendar tab — 28-day Monday-start grid (pure CSS, not a chart).
 * States: logged (accent gradient) / missed / future / today.
 */

const WEEKDAY_HEADERS = ["一", "二", "三", "四", "五", "六", "日"];

const CELL_STYLES: Record<string, React.CSSProperties> = {
  logged: {
    background: "var(--grad-accent)",
    color: "var(--accent-ink)",
  },
  missed: {
    background: "var(--surface-2)",
    color: "var(--ink-3)",
  },
  future: {
    background: "transparent",
    color: "var(--ink-3)",
    opacity: 0.45,
  },
};

const LEGEND: { label: string; style: React.CSSProperties }[] = [
  { label: "已记录", style: { background: "var(--grad-accent)" } },
  { label: "未记录", style: { background: "var(--surface-2)", border: "1px solid var(--line)" } },
  { label: "未来", style: { border: "1px dashed var(--line)" } },
  { label: "今天", style: { border: "2px solid var(--accent)" } },
];

export default function CalendarHeatmap({
  calendar,
}: {
  calendar: InsightsPayload["calendar"];
}) {
  // calendar starts on the Monday of the first week — already aligned
  const weeks: InsightsPayload["calendar"][] = [];
  for (let i = 0; i < calendar.length; i += 7) {
    weeks.push(calendar.slice(i, i + 7));
  }

  return (
    <Card className="p-5">
      <h3 className="text-[0.95rem] font-semibold mb-3">近 4 周记录日历</h3>
      <div className="grid grid-cols-7 gap-1.5 mb-1.5">
        {WEEKDAY_HEADERS.map((d) => (
          <div key={d} className="text-center text-[0.75rem] text-ink-3">
            {d}
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1.5">
            {week.map((day) => {
              const style = CELL_STYLES[day.status === "today" ? "logged" : day.status] ?? CELL_STYLES.missed;
              return (
                <div
                  key={day.date}
                  title={`${day.date}${
                    day.status === "logged" ? " · 已记录" : day.status === "today" ? " · 今天" : ""
                  }`}
                  className="aspect-square rounded-lg flex items-center justify-center text-[0.85rem] font-medium"
                  style={{
                    ...style,
                    ...(day.status === "today" ? { border: "2px solid var(--accent)" } : {}),
                  }}
                >
                  {Number(day.date.slice(8, 10))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 mt-4 text-[0.75rem] text-ink-3">
        {LEGEND.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-3.5 rounded" style={item.style} />
            {item.label}
          </span>
        ))}
      </div>
    </Card>
  );
}
