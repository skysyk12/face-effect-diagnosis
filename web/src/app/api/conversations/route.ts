import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { createConversation, listConversations } from "@/lib/db/conversations";
import { runAgentTurn } from "@/lib/agent/loop";
import { resolveProviderModel } from "@/lib/ai/models";

export const runtime = "nodejs";

/** Title for a new conversation, truncated from the first message. */
function titleFromMessage(message: string): string {
  const clean = message.trim().replace(/\s+/g, " ");
  return clean.length > 24 ? `${clean.slice(0, 24)}…` : clean || "新对话";
}

/**
 * GET /api/conversations — list all conversations, newest first.
 */
export async function GET() {
  const userId = getPrimaryUserId();
  return NextResponse.json({ conversations: listConversations(userId) });
}

/**
 * POST /api/conversations — create a conversation. Optionally include a
 * first message ({ message, photoIds?, provider?, model? }) which runs a
 * full agent turn immediately.
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: {
    message?: string;
    photoIds?: number[];
    provider?: string;
    model?: string;
  } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body is fine — just create an empty conversation */
  }

  const message = (body.message || "").trim();
  const photoIds = Array.isArray(body.photoIds)
    ? body.photoIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : undefined;

  const conversation = createConversation(userId, message ? titleFromMessage(message) : "新对话");

  if (!message && !photoIds?.length) {
    return NextResponse.json({ conversation, turn: null }, { status: 201 });
  }

  const { provider, model } = resolveProviderModel(body.provider, body.model);
  const turn = await runAgentTurn({
    conversationId: conversation.id,
    userText: message || "（用户上传了照片）",
    photoIds,
    provider,
    model,
    userId,
  });

  return NextResponse.json({ conversation, turn }, { status: 201 });
}
