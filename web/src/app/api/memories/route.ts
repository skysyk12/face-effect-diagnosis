import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import {
  addMemory,
  listMemories,
  searchMemories,
  type MemoryKind,
  type MemoryStatus,
} from "@/lib/db/memories";

export const runtime = "nodejs";

const KINDS: MemoryKind[] = ["fact", "preference", "episode", "insight", "plan"];
const STATUSES: MemoryStatus[] = ["active", "superseded", "deleted"];

/**
 * GET /api/memories?status=&kind=&keyword=&limit= — 列出/检索长期记忆。
 * POST /api/memories — 手动添加 { content*, kind*, tags?, importance? }。
 */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") as MemoryStatus | null;
  const kind = sp.get("kind") as MemoryKind | null;
  const keyword = sp.get("keyword") ?? undefined;
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 200));

  if (status && !STATUSES.includes(status)) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }
  if (kind && !KINDS.includes(kind)) {
    return NextResponse.json({ error: "invalid kind" }, { status: 400 });
  }

  const memories = keyword?.trim()
    ? searchMemories(userId, { keyword, kind: kind ?? undefined, limit })
    : listMemories(userId, {
        status: status ?? undefined,
        kind: kind ?? undefined,
        limit,
      });
  return NextResponse.json({ memories });
}

export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: { content?: string; kind?: string; tags?: string[]; importance?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const content = (body.content ?? "").trim();
  const kind = body.kind as MemoryKind;
  if (content.length < 4) {
    return NextResponse.json({ error: "content 至少 4 个字" }, { status: 400 });
  }
  if (!KINDS.includes(kind)) {
    return NextResponse.json({ error: "invalid kind" }, { status: 400 });
  }

  const { memory, merged } = addMemory({
    user_id: userId,
    kind,
    content,
    tags: Array.isArray(body.tags) ? body.tags.filter((t) => typeof t === "string") : [],
    source: "manual",
    importance: body.importance,
  });
  return NextResponse.json({ memory, merged });
}
