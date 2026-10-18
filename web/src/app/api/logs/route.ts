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
    // 指标优先取照片自己的 AI 分析，其次当日日志；都没有留 null
    //（前端显示"未分析"），绝不兜底成 0 —— 0 是"皮肤很好"的意思。
    return {
      id: photo.id,
      date: photo.log_date,
      path: photo.file_path,
      side: photo.side,
      redness: photo.analysis?.redness ?? log?.redness_score ?? null,
      acne: photo.analysis?.acne_count ?? log?.acne_count ?? null,
    };
  });

  return NextResponse.json({ logs, photos });
}
