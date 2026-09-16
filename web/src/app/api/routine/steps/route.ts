import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { addRoutineStep } from "@/lib/db/routine";
import { PRODUCT_CATEGORIES, ROUTINE_TYPES } from "@/lib/constants";

export const runtime = "nodejs";

/**
 * POST /api/routine/steps — add a step. Body:
 * { routine_type* ∈ morning|evening, product_id? (copies name/category from
 *   the product), product_name? + category? (free-text step), step_order?, notes? }
 * Either product_id or a non-empty product_name is required.
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const routineType = body.routine_type;
  if (typeof routineType !== "string" || !(ROUTINE_TYPES as readonly string[]).includes(routineType)) {
    return NextResponse.json({ error: "routine_type must be morning or evening" }, { status: 400 });
  }

  const productId = body.product_id === undefined ? undefined : Number(body.product_id);
  if (productId !== undefined && (!Number.isInteger(productId) || productId <= 0)) {
    return NextResponse.json({ error: "Invalid product_id" }, { status: 400 });
  }

  const productName = typeof body.product_name === "string" ? body.product_name.trim() : "";
  if (productId === undefined && !productName) {
    return NextResponse.json({ error: "product_id or product_name is required" }, { status: 400 });
  }

  const category = typeof body.category === "string" ? body.category : "";
  if (category && !(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  if (body.step_order !== undefined) {
    const order = Number(body.step_order);
    if (!Number.isInteger(order) || order < 1) {
      return NextResponse.json({ error: "step_order must be a positive integer" }, { status: 400 });
    }
  }

  const step = addRoutineStep(userId, {
    routine_type: routineType as "morning" | "evening",
    product_id: productId,
    product_name: productName || undefined,
    category: category || undefined,
    step_order: body.step_order !== undefined ? Number(body.step_order) : undefined,
    notes: typeof body.notes === "string" ? body.notes.trim() || null : null,
  });
  if (!step) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json({ step }, { status: 201 });
}
