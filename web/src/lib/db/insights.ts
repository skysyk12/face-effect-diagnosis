import { daysBefore, todayStr } from "../dates";
import { getLogsInRange } from "./index";
import type { InsightsPayload } from "@/types";

/**
 * Server-side analytics for the insights page — the port of ui_insights.py.
 * All aggregation (trends, moving average, distribution, Pearson r,
 * trigger averages, calendar) happens here so the client only renders.
 */

export const INSIGHTS_DAYS = [7, 30, 90, 365] as const;
export type InsightsDays = (typeof INSIGHTS_DAYS)[number];

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

function pearson(pairs: [number, number][]): number | null {
  if (pairs.length < 3) return null;
  const n = pairs.length;
  const mx = pairs.reduce((s, [x]) => s + x, 0) / n;
  const my = pairs.reduce((s, [, y]) => s + y, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (const [x, y] of pairs) {
    const dx = x - mx;
    const dy = y - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  if (dx2 === 0 || dy2 === 0) return null;
  return num / Math.sqrt(dx2 * dy2);
}

/** recent half vs older half of an ascending series; positive delta = worse */
function halfWindowTrend(values: number[]): { delta: number; direction: "up" | "down" | "flat" } | null {
  if (values.length < 2) return null;
  const mid = Math.floor(values.length / 2);
  const older = mean(values.slice(0, mid));
  const recent = mean(values.slice(mid));
  if (older === null || recent === null) return null;
  const delta = recent - older;
  if (delta > 0.05) return { delta: round1(delta)!, direction: "up" };
  if (delta < -0.05) return { delta: round1(delta)!, direction: "down" };
  return { delta: round1(delta)!, direction: "flat" };
}

export function getInsights(days: InsightsDays, userId: number): InsightsPayload {
  const today = todayStr();
  const logs = getLogsInRange({
    from: daysBefore(today, days),
    to: today,
    userId,
    limit: 400,
  });
  // ascending — the series/charts want chronological order
  logs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // --- summary ---
  const rednessValues = logs.map((l) => l.redness_score).filter((v): v is number => v !== null);
  const acneValues = logs.map((l) => l.acne_count).filter((v): v is number => v !== null);
  const sleepValues = logs.map((l) => l.sleep_hours).filter((v): v is number => v !== null);

  const summary: InsightsPayload["summary"] = {
    avgRedness: round1(mean(rednessValues)),
    avgAcne: round1(mean(acneValues)),
    avgSleep: round1(mean(sleepValues)),
    totalEntries: logs.length,
    rednessTrend: halfWindowTrend(rednessValues),
    acneTrend: halfWindowTrend(acneValues),
  };

  // --- series with 3-point moving average (min_periods 1) ---
  const rednessByIndex = logs.map((l) => l.redness_score);
  const series = logs.map((log, i) => {
    const window: number[] = [];
    for (let j = Math.max(0, i - 2); j <= i; j++) {
      if (rednessByIndex[j] !== null && rednessByIndex[j] !== undefined) {
        window.push(rednessByIndex[j] as number);
      }
    }
    return {
      date: log.date,
      redness: log.redness_score,
      acne: log.acne_count,
      sleep: log.sleep_hours,
      rednessMA: round1(mean(window)),
    };
  });

  // --- redness distribution: low ≤3 / mid ≤6 / high >6, all buckets present ---
  const buckets: Record<"低" | "中" | "高", number> = { 低: 0, 中: 0, 高: 0 };
  for (const v of rednessValues) {
    if (v <= 3) buckets.低 += 1;
    else if (v <= 6) buckets.中 += 1;
    else buckets.高 += 1;
  }
  const distribution = (Object.keys(buckets) as ("低" | "中" | "高")[]).map((level) => ({
    level,
    count: buckets[level],
  }));

  // --- correlations (need ≥3 rows with both values) ---
  const sleepRednessPairs: [number, number][] = [];
  const sleepRednessPoints: { sleep: number; redness: number; date: string }[] = [];
  const sleepAcnePairs: [number, number][] = [];
  const sleepAcnePoints: { sleep: number; acne: number; date: string }[] = [];
  for (const log of logs) {
    if (log.sleep_hours !== null && log.redness_score !== null) {
      sleepRednessPairs.push([log.sleep_hours, log.redness_score]);
      sleepRednessPoints.push({ sleep: log.sleep_hours, redness: log.redness_score, date: log.date });
    }
    if (log.sleep_hours !== null && log.acne_count !== null) {
      sleepAcnePairs.push([log.sleep_hours, log.acne_count]);
      sleepAcnePoints.push({ sleep: log.sleep_hours, acne: log.acne_count, date: log.date });
    }
  }
  const correlations: InsightsPayload["correlations"] =
    sleepRednessPairs.length >= 3 && sleepAcnePairs.length >= 3
      ? {
          sleepRedness: { r: round1(pearson(sleepRednessPairs)), points: sleepRednessPoints },
          sleepAcne: { r: round1(pearson(sleepAcnePairs)), points: sleepAcnePoints },
        }
      : null;

  // --- diet triggers: per-tag average on the days the tag was logged ---
  const triggerStats = new Map<string, { redness: number[]; acne: number[] }>();
  for (const log of logs) {
    // LogRow.diet_tags is already a parsed string[]
    for (const tag of log.diet_tags) {
      let entry = triggerStats.get(tag);
      if (!entry) {
        entry = { redness: [], acne: [] };
        triggerStats.set(tag, entry);
      }
      if (log.redness_score !== null) entry.redness.push(log.redness_score);
      if (log.acne_count !== null) entry.acne.push(log.acne_count);
    }
  }
  const triggers = [...triggerStats.entries()]
    .map(([tag, entry]) => ({
      tag,
      avgRedness: round1(mean(entry.redness)),
      avgAcne: round1(mean(entry.acne)),
      count: entry.redness.length + entry.acne.length > 0
        ? Math.max(entry.redness.length, entry.acne.length)
        : 0,
    }))
    .sort((a, b) => (a.avgRedness ?? 0) - (b.avgRedness ?? 0));

  // --- 28-day calendar, Monday-start weeks ---
  const loggedDates = new Set(logs.map((l) => l.date));
  const todayDate = new Date(`${today}T00:00:00`);
  const end = new Date(todayDate);
  end.setDate(end.getDate() + ((7 - ((end.getDay() + 6) % 7)) % 7)); // Sunday on/after today
  const calendar: InsightsPayload["calendar"] = [];
  for (let i = 27; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(d.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${day}`;
    const status: InsightsPayload["calendar"][number]["status"] =
      dateStr === today
        ? "today"
        : d > todayDate
          ? "future"
          : loggedDates.has(dateStr)
            ? "logged"
            : "missed";
    calendar.push({ date: dateStr, status });
  }

  return { days, summary, series, distribution, correlations, triggers, calendar };
}
