import { NextRequest, NextResponse } from "next/server";
import { getLogsInRange, getLogStats, getPrimaryUserId, getUserArchive } from "@/lib/db";
import { getInsights } from "@/lib/db/insights";
import {
  getWeeklyReport,
  listComparisons,
  listWeeklyReports,
  upsertWeeklyReport,
} from "@/lib/db/comparisons";
import { buildArchiveContext } from "@/lib/ai/text";
import { chatText } from "@/lib/ai/providers";
import { resolveProviderModel } from "@/lib/ai/models";
import { isDateStr, toDateStr, todayStr } from "@/lib/dates";

export const runtime = "nodejs";

/** 本地时区本周一（week_start 规范）。 */
function currentWeekStart(): string {
  const d = new Date();
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - dow);
  return toDateStr(d);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/** GET /api/insights/report — 历史周报列表（新→旧）；?week_start= 查单周。 */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();
  const weekStart = req.nextUrl.searchParams.get("week_start");
  if (weekStart) {
    if (!isDateStr(weekStart)) {
      return NextResponse.json({ error: "week_start is invalid" }, { status: 400 });
    }
    return NextResponse.json({ report: getWeeklyReport(userId, weekStart) });
  }
  return NextResponse.json({ reports: listWeeklyReports(userId) });
}

/**
 * POST /api/insights/report — 生成/覆盖本周（或指定周）AI 周报。
 * Body: { week_start?, provider?, model? }。注入近 7/30 天洞察 + 14 天
 * 原始记录 + 照片对比结论 + 档案画像；小数据诚实降级（本周记录 <4 天）。
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    /* 空 body 走默认 */
  }
  const weekStart =
    typeof body.week_start === "string" && isDateStr(body.week_start)
      ? body.week_start
      : currentWeekStart();

  const { provider, model } = resolveProviderModel(
    typeof body.provider === "string" ? body.provider : undefined,
    typeof body.model === "string" ? body.model : undefined,
  );

  const today = todayStr();
  const weekEnd = weekStart > today ? weekStart : today < addDays(weekStart, 6) ? today : addDays(weekStart, 6);

  // 本周记录天数（诚实降级依据）+ 近 14 天原始序列（前后周比较依据）
  const weekLogs = getLogsInRange({ from: weekStart, to: weekEnd, userId, limit: 7 });
  const logDays = weekLogs.length;
  const recentLogs = getLogsInRange({ from: addDays(weekEnd, -13), to: weekEnd, userId, limit: 14 });

  const insights7 = getInsights(7, userId);
  const stats30 = getLogStats(30, userId);
  const comparisons = listComparisons(userId, 5);
  const archiveBlock = buildArchiveContext(getUserArchive(userId));

  const logLine = (l: (typeof recentLogs)[number]) =>
    `${l.date}: 泛红${l.redness_score ?? "—"} 痘痘${l.acne_count ?? "—"} 睡眠${l.sleep_hours ?? "—"}h${l.diet_tags.length ? ` 饮食[${l.diet_tags.join(",")}]` : ""}${l.skin_notes ? ` 备注:${l.skin_notes.slice(0, 40)}` : ""}`;

  const corr = insights7.correlations;
  const corrLine = corr
    ? `睡眠-泛红 r=${corr.sleepRedness.r?.toFixed(2) ?? "—"}，睡眠-痘痘 r=${corr.sleepAcne.r?.toFixed(2) ?? "—"}（近7天）`
    : "近7天数据点不足，未计算相关性";

  const comparisonLines = comparisons
    .map((c) => `- ${c.created_at?.slice(0, 10) ?? ""} 对比#${c.id}（${c.result.overall}）：${c.result.narrative}`)
    .join("\n");

  const prompt = `你是用户的皮肤健康周报撰写助手。请根据以下真实数据写一份周报（markdown，中文，口语化、可执行）。

## 本周覆盖
${weekStart} ~ ${weekEnd}，本周记录 ${logDays}/7 天

## 近 14 天原始记录（前 7 天=上一周，后 7 天=本周）
${recentLogs.length ? recentLogs.map(logLine).join("\n") : "（无记录）"}

## 近 7 天统计
- 平均泛红: ${insights7.summary.avgRedness?.toFixed(1) ?? "—"}/10（趋势 ${insights7.summary.rednessTrend?.direction ?? "—"} ${insights7.summary.rednessTrend?.delta ?? ""}）
- 平均痘痘: ${insights7.summary.avgAcne?.toFixed(1) ?? "—"}（趋势 ${insights7.summary.acneTrend?.direction ?? "—"} ${insights7.summary.acneTrend?.delta ?? ""}）
- 平均睡眠: ${insights7.summary.avgSleep?.toFixed(1) ?? "—"}h
- ${corrLine}
${stats30.avg_redness !== null ? `- 近 30 天均值参考: 泛红 ${stats30.avg_redness.toFixed(1)}，痘痘 ${stats30.avg_acne?.toFixed(1) ?? "—"}，睡眠 ${stats30.avg_sleep?.toFixed(1) ?? "—"}h` : ""}

## 近期照片 AI 对比结论
${comparisonLines || "（暂无）"}

## 用户画像档案
${archiveBlock || "（暂无）"}

## 写作要求
1. **趋势解读**：把数字变成叙事（"泛红从 X 降到 Y"而非罗列均值）；前后两周对比着说。
2. **触发因素**：只在证据充分时关联（相关系数 |r|<0.3 或样本太少时必须明说"证据不足，暂不关联"）。
3. **下周建议**：2-3 条具体可执行的建议，结合画像与在用产品。
4. **诚实降级**：本周记录不足 4 天时，周报开头必须明确写"本周仅记录 X/7 天，数据不足以得出趋势结论"，然后主要给记录鼓励与轻量建议，不做趋势断言。
5. 不做医疗诊断/疗效承诺；篇幅 ≤400 字；用 ## 小标题分段。`;

  const result = await chatText(provider, model, { messages: [{ role: "user", content: prompt }] }, 120_000);
  if (!result.ok) {
    return NextResponse.json(
      { error: `AI 调用失败（${result.error.kind}）: ${result.error.message}` },
      { status: 502 },
    );
  }

  const report = upsertWeeklyReport({
    user_id: userId,
    week_start: weekStart,
    content: result.content.trim(),
    model,
    log_days: logDays,
  });
  return NextResponse.json({ report });
}
