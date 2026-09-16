import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { deleteRoutineStep, swapStepOrder, updateRoutineStep } from "@/lib/db/routine";
import { PRODUCT_CATEGORIES } from "@/lib/constants";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * PATCH /api/routine/steps/[id] — edit a step's order/notes/name/category,
 * or swap orders with another step: body { swap_with: <other step id> }.
 * DELETE /api/routine/steps/[id] — remove a step (no renumbering; gaps ok).
 */
export async function PATCH(req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const userId = getPrimaryUserId();

  if (body.swap_with !== undefined) {
    const otherId = Number(body.swap_with);
    if (!Number.isInteger(otherId) || otherId <= 0 || otherId === id) {
      return NextResponse.json({ error: "Invalid swap_with" }, { status: 400 });
    }
    if (!swapStepOrder(userId, id, otherId)) {
      return NextResponse.json({ error: "Step not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }

  const category = typeof body.category === "string" ? body.category : undefined;
  if (category !== undefined && !(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  if (body.step_order !== undefined) {
    const order = Number(body.step_order);
    if (!Number.isInteger(order) || order < 1) {
      return NextResponse.json({ error: "step_order must be a positive integer" }, { status: 400 });
    }
  }

  const patch: Parameters<typeof updateRoutineStep>[2] = {};
  if (body.step_order !== undefined) patch.step_order = Number(body.step_order);
  if (body.notes !== undefined) patch.notes = typeof body.notes === "string" ? body.notes.trim() || null : null;
  if (body.product_name !== undefined && typeof body.product_name === "string")
    patch.product_name = body.product_name;
  if (category !== undefined) patch.category = category;

  const step = updateRoutineStep(userId, id, patch);
  if (!step) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ step });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const userId = getPrimaryUserId();
  if (!deleteRoutineStep(userId, id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
