import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { completeRoutine } from "@/lib/db/routine";
import { ROUTINE_TYPES } from "@/lib/constants";
import { isDateStr, todayStr } from "@/lib/dates";

export const runtime = "nodejs";

/**
 * POST /api/routine/completions — mark a routine as done for a date.
 * Body: { routine_type*, date? (default today) }. Idempotent: repeating a
 * call for an already-completed (type, date) returns { created: false }.
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const routineType = body.routine_type;
  if (typeof routineType !== "string" || !(ROUTINE_TYPES as readonly string[]).includes(routineType)) {
    return NextResponse.json({ error: "routine_type must be morning or evening" }, { status: 400 });
  }

  const date = body.date === undefined ? todayStr() : body.date;
  if (!isDateStr(date)) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  }

  const result = completeRoutine(userId, routineType as "morning" | "evening", date);
  return NextResponse.json(result);
}
