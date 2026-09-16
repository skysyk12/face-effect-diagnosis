"use client";

import type { InsightsPayload } from "@/types";

/**
 * Calendar tab — 28-day Monday-start grid (pure CSS, not a chart).
 * States: logged (gradient) / missed / future / today.
 */

const WEEKDAY_HEADERS = ["一", "二", "三", "四", "五", "六", "日"];

const CELL_STYLES: Record<string, React.CSSProperties> = {
  logged: {
    background: "linear-gradient(135deg, #E8B4BC, #C9B8D9)",
    color: "#fff",
  },
  missed: {
    background: "rgba(232, 180, 188, 0.1)",
    color: "var(--lumina-text-tertiary)",
  },
  future: {
    background: "rgba(200, 200, 200, 0.1)",
    color: "#c8c8c8",
  },
};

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
    <div className="lumina-card" style={{ padding: "1.25rem" }}>
      <h3 className="text-[0.95rem] font-semibold mb-3">近 4 周记录日历</h3>
      <div className="grid grid-cols-7 gap-1.5 mb-1.5">
        {WEEKDAY_HEADERS.map((d) => (
          <div key={d} className="text-center text-[0.75rem] text-[var(--lumina-text-tertiary)]">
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
                    ...(day.status === "today" ? { border: "2px solid #E8B4BC" } : {}),
                  }}
                >
                  {Number(day.date.slice(8, 10))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 mt-4 text-[0.75rem] text-[var(--lumina-text-tertiary)]">
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block w-3.5 h-3.5 rounded"
            style={{ background: "linear-gradient(135deg, #E8B4BC, #C9B8D9)" }}
          />
          已记录
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-3.5 rounded" style={{ background: "rgba(232, 180, 188, 0.2)" }} />
          未记录
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-3.5 rounded" style={{ background: "rgba(200, 200, 200, 0.2)" }} />
          未来
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block w-3.5 h-3.5 rounded"
            style={{ border: "2px solid #E8B4BC" }}
          />
          今天
        </span>
      </div>
    </div>
  );
}
