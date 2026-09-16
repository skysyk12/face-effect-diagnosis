import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { getInsights, INSIGHTS_DAYS } from "@/lib/db/insights";

export const runtime = "nodejs";

/**
 * GET /api/insights?days=30 — all analytics for the insights page,
 * computed server-side (summary, series + moving average, distribution,
 * correlations, triggers, 28-day calendar).
 */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();

  const rawDays = req.nextUrl.searchParams.get("days");
  if (rawDays === null) {
    return NextResponse.json(getInsights(30, userId));
  }
  const daysParam = Number(rawDays);
  if (!(INSIGHTS_DAYS as readonly number[]).includes(daysParam)) {
    return NextResponse.json(
      { error: `days must be one of: ${INSIGHTS_DAYS.join(", ")}` },
      { status: 400 },
    );
  }
  return NextResponse.json(getInsights(daysParam as (typeof INSIGHTS_DAYS)[number], userId));
}
