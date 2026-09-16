import { getDb } from "./index";
import type { ProductRow } from "@/types";

/**
 * Product CRUD for the v4 products table (user-scoped). The is_active
 * column is INTEGER 0/1 in SQLite and mapped to boolean here.
 */

interface RawProductRow {
  id: number;
  user_id: number;
  name: string;
  brand: string | null;
  category: string;
  date_started: string | null;
  is_active: number;
  price: number | null;
  ingredients: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

function toProductRow(raw: RawProductRow): ProductRow {
  return { ...raw, is_active: raw.is_active === 1 };
}

export interface ProductInput {
  name: string;
  brand?: string | null;
  category: string;
  date_started?: string | null;
  is_active?: boolean;
  price?: number | null;
  ingredients?: string | null;
  notes?: string | null;
}

export function listProducts(
  userId: number,
  opts: { activeOnly?: boolean } = {},
): ProductRow[] {
  const where = opts.activeOnly ? "WHERE user_id = ? AND is_active = 1" : "WHERE user_id = ?";
  const rows = getDb()
    .prepare(`SELECT * FROM products ${where} ORDER BY is_active DESC, name`)
    .all(userId) as RawProductRow[];
  return rows.map(toProductRow);
}

export function getProduct(id: number, userId: number): ProductRow | null {
  const row = getDb()
    .prepare("SELECT * FROM products WHERE id = ? AND user_id = ? LIMIT 1")
    .get(id, userId) as RawProductRow | undefined;
  return row ? toProductRow(row) : null;
}

export function createProduct(userId: number, input: ProductInput): ProductRow {
  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO products (user_id, name, brand, category, date_started, is_active, price, ingredients, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      userId,
      input.name,
      input.brand ?? null,
      input.category,
      input.date_started ?? null,
      input.is_active === false ? 0 : 1,
      input.price ?? null,
      input.ingredients ?? null,
      input.notes ?? null,
    );
  return getProduct(info.lastInsertRowid as number, userId)!;
}

/** Partial update — only the provided fields are written. */
export function updateProduct(
  userId: number,
  id: number,
  patch: Partial<ProductInput>,
): ProductRow | null {
  const db = getDb();
  const existing = getProduct(id, userId);
  if (!existing) return null;

  const sets: string[] = [];
  const params: unknown[] = [];
  const fieldMap: [keyof ProductInput, string, (v: unknown) => unknown][] = [
    ["name", "name", (v) => v as string],
    ["brand", "brand", (v) => (v as string | null) ?? null],
    ["category", "category", (v) => v as string],
    ["date_started", "date_started", (v) => (v as string | null) ?? null],
    ["price", "price", (v) => (v as number | null) ?? null],
    ["ingredients", "ingredients", (v) => (v as string | null) ?? null],
    ["notes", "notes", (v) => (v as string | null) ?? null],
  ];
  for (const [key, column, coerce] of fieldMap) {
    const value = patch[key];
    if (value !== undefined) {
      sets.push(`${column} = ?`);
      params.push(coerce(value));
    }
  }
  if (patch.is_active !== undefined) {
    sets.push("is_active = ?");
    params.push(patch.is_active ? 1 : 0);
  }
  if (sets.length === 0) return existing;

  sets.push("updated_at = CURRENT_TIMESTAMP");
  db.prepare(`UPDATE products SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).run(
    ...params,
    id,
    userId,
  );
  return getProduct(id, userId);
}

export function deleteProduct(userId: number, id: number): boolean {
  // routine_steps.product_id is ON DELETE SET NULL — the step's copied
  // product_name survives the deletion.
  const info = getDb()
    .prepare("DELETE FROM products WHERE id = ? AND user_id = ?")
    .run(id, userId);
  return info.changes > 0;
}
