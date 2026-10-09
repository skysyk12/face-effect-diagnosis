import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { getMemoryById, setMemoryStatus, type MemoryStatus } from "@/lib/db/memories";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const VALID: MemoryStatus[] = ["active", "superseded", "deleted"];

async function parseId(ctx: RouteContext): Promise<number | null> {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** PATCH /api/memories/[id] — 状态切换 { status: active|superseded|deleted }（软操作，不物理删除）。 */
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const id = await parseId(ctx);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const userId = getPrimaryUserId();
  let body: { status?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const status = body.status as MemoryStatus;
  if (!VALID.includes(status)) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }
  if (!setMemoryStatus(id, userId, status)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ memory: getMemoryById(id, userId) });
}

/** DELETE /api/memories/[id] — 软删除（status='deleted'）。 */
export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const id = await parseId(ctx);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const userId = getPrimaryUserId();
  if (!setMemoryStatus(id, userId, "deleted")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
