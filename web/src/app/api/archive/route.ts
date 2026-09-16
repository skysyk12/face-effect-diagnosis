import { NextResponse } from "next/server";
import { getPrimaryUserId, getUserArchive, getUserArchiveEvents } from "@/lib/db";

export const runtime = "nodejs";

/** GET /api/archive — the cross-session profile memory + event log. */
export async function GET() {
  const userId = getPrimaryUserId();
  const archive = getUserArchive(userId);
  const events = getUserArchiveEvents(userId, 20);
  return NextResponse.json({ archive, events });
}
