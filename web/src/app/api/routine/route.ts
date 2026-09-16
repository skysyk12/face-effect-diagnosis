import { NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import {
  getRecentCompletions,
  getRoutineSteps,
  getRoutineStreak,
  isRoutineCompletedToday,
} from "@/lib/db/routine";

export const runtime = "nodejs";

/**
 * GET /api/routine — morning/evening steps, streaks, today's completion
 * state and recent completions for the routine page.
 */
export async function GET() {
  const userId = getPrimaryUserId();
  const { morning, evening } = getRoutineSteps(userId);
  return NextResponse.json({
    morning,
    evening,
    streaks: {
      morning: getRoutineStreak(userId, "morning"),
      evening: getRoutineStreak(userId, "evening"),
    },
    todayCompleted: {
      morning: isRoutineCompletedToday(userId, "morning"),
      evening: isRoutineCompletedToday(userId, "evening"),
    },
    recentCompletions: getRecentCompletions(userId, 28),
  });
}
