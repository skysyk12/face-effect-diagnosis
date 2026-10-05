import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import {
  getConversation,
  getFirstMessages,
  renameConversation,
} from "@/lib/db/conversations";
import { chatText } from "@/lib/ai/providers";
import { resolveProviderModel } from "@/lib/ai/models";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/conversations/[id]/title — generate a short title from the
 * first exchange. Idempotent: only runs while the title is still "新对话";
 * otherwise returns the existing title with generated:false.
 * Body (optional): { provider?, model? } — defaults to the catalogue default.
 */
export async function POST(req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const conversationId = Number(rawId);
  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const userId = getPrimaryUserId();
  const conversation = getConversation(conversationId, userId);
  if (!conversation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (conversation.title !== "新对话") {
    return NextResponse.json({ title: conversation.title, generated: false });
  }

  let body: { provider?: string; model?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    /* empty body is fine — defaults apply */
  }
  const { provider, model } = resolveProviderModel(body.provider, body.model);

  const excerpt = getFirstMessages(conversationId, 4)
    .filter((m) => m.role !== "tool")
    .slice(0, 2)
    .map((m) => `${m.role === "user" ? "用户" : "AI"}：${m.content.slice(0, 200)}`)
    .join("\n");
  if (!excerpt) {
    return NextResponse.json({ title: conversation.title, generated: false });
  }

  const result = await chatText(
    provider,
    model,
    {
      messages: [
        {
          role: "user",
          content: `请为以下护肤顾问对话生成一个简短标题，不超过 12 个字。只输出标题本身：不要引号、不要书名号、不要标点结尾、不要任何解释。\n\n${excerpt}`,
        },
      ],
      temperature: 0.3,
    },
    20_000,
  );

  if (!result.ok) {
    return NextResponse.json({ title: conversation.title, generated: false });
  }

  const cleaned = result.content
    .trim()
    .split("\n")[0]
    .replace(/^[「《"'\s]+|[」》"'\s。！？.!?…]+$/g, "")
    .slice(0, 16)
    .trim();
  if (!cleaned) {
    return NextResponse.json({ title: conversation.title, generated: false });
  }

  renameConversation(conversationId, userId, cleaned);
  return NextResponse.json({ title: cleaned, generated: true });
}
