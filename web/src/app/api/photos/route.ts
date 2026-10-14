import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { createPhoto, getPrimaryUserId, listPhotos } from "@/lib/db";
import { LUMINA_ROOT } from "@/lib/paths";
import { saveUploadWithMeta } from "@/lib/images";
import { todayStr } from "@/lib/dates";

export const runtime = "nodejs";

/**
 * POST /api/photos — multipart form with `files`. Saves each photo to
 * images/ (EXIF date + filename side hint) and creates a photos row.
 * Upload only: no AI runs here — analysis happens when the agent calls
 * analyze_photo, so text-only models never produce fake metrics.
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No files uploaded" }, { status: 400 });
  }

  const today = todayStr();
  const photos: {
    id: number;
    url: string;
    date: string;
    side: string;
    file: string;
    dateUnverified: boolean;
  }[] = [];
  const errors: { file: string; error: string }[] = [];

  for (const file of files) {
    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      const saved = await saveUploadWithMeta(buffer, file.name, today);

      // store the path relative to the project root
      const rel = path
        .relative(LUMINA_ROOT, saved.finalPath)
        .split(path.sep)
        .join("/");

      const photo = createPhoto({
        user_id: userId,
        log_date: saved.date,
        file_path: rel,
        side: saved.side === "left" || saved.side === "right" ? saved.side : "unknown",
        source: "upload",
        date_source: saved.dateSource,
      });

      photos.push({
        id: photo.id,
        url: `/api/images?id=${photo.id}`,
        date: photo.log_date,
        side: photo.side,
        file: saved.originalName,
        dateUnverified: photo.date_source === "fallback",
      });
    } catch (e) {
      errors.push({
        file: file.name,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return NextResponse.json({ photos, errors }, { status: errors.length && !photos.length ? 500 : 201 });
}

/** GET /api/photos — photo list (metadata only). */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();
  const date = req.nextUrl.searchParams.get("date") || undefined;
  const photos = listPhotos({
    user_id: userId,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    limit: 100,
  });
  return NextResponse.json({
    photos: photos.map((p) => ({
      id: p.id,
      url: `/api/images?id=${p.id}`,
      date: p.log_date,
      side: p.side,
      analyzed: p.analysis !== null,
    })),
  });
}
