import { NextRequest, NextResponse } from "next/server";
import { deletePhoto, getPhotoById, updatePhotoDate, updatePhotoFilePath, updatePhotoSide } from "@/lib/db";
import { deleteImageFile, renamePhotoFile } from "@/lib/images";
import { isDateStr } from "@/lib/dates";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const SIDES = ["left", "right", "unknown"] as const;
type PhotoSide = (typeof SIDES)[number];

async function parseId(ctx: RouteContext): Promise<number | null> {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * PATCH /api/photos/[id] — correct a photo's side and/or date from the UI.
 * Body: { side?: "left"|"right"|"unknown", date?: "YYYY-MM-DD" }.
 * Renames the stored file to the canonical `<date>_<side>_<name>` form when
 * either changes; a date change also marks date_source='user' (user-confirmed).
 */
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const id = await parseId(ctx);
  if (id === null) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const side = typeof body.side === "string" ? body.side : undefined;
  if (side !== undefined && !(SIDES as readonly string[]).includes(side)) {
    return NextResponse.json({ error: "side must be left/right/unknown" }, { status: 400 });
  }
  const date = typeof body.date === "string" ? body.date : undefined;
  if (date !== undefined && !isDateStr(date)) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  }
  if (side === undefined && date === undefined) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const photo = getPhotoById(id);
  if (!photo) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const newSide = (side as PhotoSide | undefined) ?? photo.side;
  const newDate = date ?? photo.log_date;

  if (newSide !== photo.side || newDate !== photo.log_date) {
    const newRel = renamePhotoFile(photo, newDate, newSide);
    if (newSide !== photo.side) updatePhotoSide(id, newSide);
    if (newDate !== photo.log_date) {
      updatePhotoDate(id, newDate, newRel ?? undefined); // 标记 date_source='user'
    } else if (newRel) {
      updatePhotoFilePath(id, newRel); // 仅侧脸变化的路径更新，不动 date_source
    }
  }

  return NextResponse.json({ photo: getPhotoById(id) });
}

/**
 * DELETE /api/photos/[id] — remove the row and the stored image file
 * (logs keep their scores; photos.log_id FK cleanup is by row removal).
 */
export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const id = await parseId(ctx);
  if (id === null) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const photo = getPhotoById(id);
  if (!photo) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  deletePhoto(id);
  deleteImageFile(photo.file_path);
  return NextResponse.json({ ok: true });
}
