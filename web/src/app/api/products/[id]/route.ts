import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { deleteProduct, updateProduct } from "@/lib/db/products";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { isDateStr } from "@/lib/dates";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * PATCH /api/products/[id] — partial update (toggle status, edit fields).
 * DELETE /api/products/[id] — routine steps referencing it keep their text
 * (product_id FK is ON DELETE SET NULL).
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

  const category = typeof body.category === "string" ? body.category : undefined;
  if (category !== undefined && !(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  if (body.date_started !== undefined && body.date_started !== null && !isDateStr(body.date_started)) {
    return NextResponse.json({ error: "date_started must be YYYY-MM-DD" }, { status: 400 });
  }
  if (body.price !== undefined && body.price !== null) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: "price must be a non-negative number" }, { status: 400 });
    }
  }

  const userId = getPrimaryUserId();
  const patch: Parameters<typeof updateProduct>[2] = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if (body.brand !== undefined) patch.brand = typeof body.brand === "string" ? body.brand.trim() || null : null;
  if (body.category !== undefined) patch.category = category!;
  if (body.date_started !== undefined)
    patch.date_started = typeof body.date_started === "string" && body.date_started ? body.date_started : null;
  if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);
  if (body.price !== undefined) patch.price = body.price === null ? null : Number(body.price);
  if (body.ingredients !== undefined)
    patch.ingredients = typeof body.ingredients === "string" ? body.ingredients.trim() || null : null;
  if (body.notes !== undefined) patch.notes = typeof body.notes === "string" ? body.notes.trim() || null : null;

  const product = updateProduct(userId, id, patch);
  if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ product });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext) {
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const userId = getPrimaryUserId();
  if (!deleteProduct(userId, id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
