import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { getConversation } from "@/lib/db/conversations";
import { runAgentTurn } from "@/lib/agent/loop";
import { resolveProviderModel } from "@/lib/ai/models";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/conversations/[id]/messages — one full agent turn.
 * Body: { text: string, photoIds?: number[], provider?, model? }
 * Response: AgentTurnResponse (assistantMessage + events + writtenData).
 */
export async function POST(req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const conversationId = Number(rawId);
  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  let body: {
    text?: string;
    photoIds?: number[];
    provider?: string;
    model?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = (body.text || "").trim();
  const photoIds = Array.isArray(body.photoIds)
    ? body.photoIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (!text && photoIds.length === 0) {
    return NextResponse.json({ error: "text or photoIds required" }, { status: 400 });
  }

  const userId = getPrimaryUserId();
  const conversation = getConversation(conversationId, userId);
  if (!conversation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { provider, model } = resolveProviderModel(body.provider, body.model);
  const turn = await runAgentTurn({
    conversationId,
    userText: text || "（用户上传了照片）",
    photoIds: photoIds.length ? photoIds : undefined,
    provider,
    model,
    userId,
  });

  return NextResponse.json(turn);
}
