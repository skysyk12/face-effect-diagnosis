import { NextRequest, NextResponse } from "next/server";
import { getPrimaryUserId } from "@/lib/db";
import { createProduct, listProducts } from "@/lib/db/products";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { isDateStr } from "@/lib/dates";

export const runtime = "nodejs";

/**
 * GET /api/products — full product list (filtering/stats are client-side).
 * POST /api/products — create. Body: { name*, brand?, category*, date_started?, is_active?, price?, ingredients?, notes? }
 */
export async function GET() {
  const userId = getPrimaryUserId();
  return NextResponse.json({ products: listProducts(userId) });
}

export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  const category = typeof body.category === "string" ? body.category : "";
  if (!(PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
    return NextResponse.json(
      { error: `category must be one of: ${PRODUCT_CATEGORIES.join(", ")}` },
      { status: 400 },
    );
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

  const product = createProduct(userId, {
    name,
    brand: typeof body.brand === "string" ? body.brand.trim() || null : null,
    category,
    date_started:
      typeof body.date_started === "string" && body.date_started ? body.date_started : null,
    is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    price: body.price == null ? null : Number(body.price),
    ingredients: typeof body.ingredients === "string" ? body.ingredients.trim() || null : null,
    notes: typeof body.notes === "string" ? body.notes.trim() || null : null,
  });
  return NextResponse.json({ product }, { status: 201 });
}
