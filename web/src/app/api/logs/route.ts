import { NextRequest, NextResponse } from "next/server";
import { getLogs, getPrimaryUserId } from "@/lib/db";
import { listPhotos } from "@/lib/db";
import type { LogRow, PhotoEntry } from "@/types";

export const runtime = "nodejs";

/**
 * GET /api/logs?days=30 — returns the logs plus a flat photo list
 * (from the photos table) ready for the timeline views. Response shape
 * { logs, photos } is unchanged; photo paths are now relative and side
 * is the raw enum (display labels are the frontend's job).
 */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();

  const daysParam = Number(req.nextUrl.searchParams.get("days"));
  const days = Number.isInteger(daysParam) && daysParam > 0 ? daysParam : 30;

  const logs: LogRow[] = getLogs(days, userId);
  const logByDate = new Map(logs.map((log) => [log.date, log]));

  const photos: PhotoEntry[] = listPhotos({ limit: 500 }).map((photo) => {
    const log = logByDate.get(photo.log_date);
    return {
      id: photo.id,
      date: photo.log_date,
      path: photo.file_path,
      side: photo.side,
      redness: log?.redness_score ?? 0,
      acne: log?.acne_count ?? 0,
    };
  });

  return NextResponse.json({ logs, photos });
}
