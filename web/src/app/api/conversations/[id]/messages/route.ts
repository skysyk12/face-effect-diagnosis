import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { getConversation } from "@/lib/db/conversations";
import { runAgentTurn } from "@/lib/agent/loop";
import { resolveProviderModel } from "@/lib/ai/models";
import type { TurnEvent } from "@/lib/agent/types";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/conversations/[id]/messages — one full agent turn.
 * Body: { text: string, photoIds?: number[], provider?, model?, stream? }
 * Default response: AgentTurnResponse JSON (unchanged).
 * With stream:true: text/event-stream — TurnEvent frames as they happen
 * (tool_start/tool_end/assistant_delta/…), terminated by a `done` event
 * carrying the full AgentTurnResponse in `payload`.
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
    stream?: boolean;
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
  const turnParams = {
    conversationId,
    userText: text || "（用户上传了照片）",
    photoIds: photoIds.length ? photoIds : undefined,
    provider,
    model,
    userId,
  };

  // ===== SSE 流式分支 =====
  if (body.stream === true) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const sendEvent = (e: TurnEvent) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        };
        try {
          const turn = await runAgentTurn({
            ...turnParams,
            stream: true,
            onEvent: sendEvent,
          });
          sendEvent({ seq: -1, type: "done", display: "完成", payload: turn });
        } catch (e) {
          sendEvent({
            seq: -1,
            type: "error",
            display: e instanceof Error ? e.message : String(e),
          });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // ===== 默认：整轮 JSON（非流式零改动） =====
  const turn = await runAgentTurn(turnParams);
  return NextResponse.json(turn);
}
