import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import {
  deleteConversation,
  getConversation,
  getConversationMessages,
  renameConversation,
} from "@/lib/db/conversations";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * GET /api/conversations/[id] — conversation detail with all messages
 * (tool activity included).
 */
export async function GET(_req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = parseId(rawId);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const userId = getPrimaryUserId();
  const conversation = getConversation(id, userId);
  if (!conversation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const messages = getConversationMessages(id, 500);
  return NextResponse.json({ conversation, messages });
}

/** PATCH /api/conversations/[id] — rename. */
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = parseId(rawId);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: { title?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const title = (body.title || "").trim().slice(0, 60);
  if (!title) return NextResponse.json({ error: "Title required" }, { status: 400 });

  const userId = getPrimaryUserId();
  if (!getConversation(id, userId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  renameConversation(id, userId, title);
  return NextResponse.json({ ok: true });
}

/** DELETE /api/conversations/[id] — delete with all messages (cascade). */
export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = parseId(rawId);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const userId = getPrimaryUserId();
  if (!deleteConversation(id, userId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
