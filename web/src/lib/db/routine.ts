import { getDb } from "./index";
import { daysBefore, todayStr } from "../dates";
import type { RoutineCompletionRow, RoutineStepRow } from "@/types";

/**
 * Routine steps & completions for the v4 schema. Steps link to products by
 * product_id (FK, ON DELETE SET NULL) with a denormalized product_name /
 * category so free-text steps and deleted products keep their text.
 */

interface RawStepRow {
  id: number;
  user_id: number;
  routine_type: "morning" | "evening";
  product_id: number | null;
  product_name: string;
  category: string;
  step_order: number;
  notes: string | null;
  created_at: string | null;
}

interface RawCompletionRow {
  id: number;
  routine_type: "morning" | "evening";
  completion_date: string;
}

export interface RoutineStepInput {
  routine_type: "morning" | "evening";
  product_id?: number;
  product_name?: string;
  category?: string;
  step_order?: number;
  notes?: string | null;
}

export function getRoutineSteps(userId: number): {
  morning: RoutineStepRow[];
  evening: RoutineStepRow[];
} {
  const rows = getDb()
    .prepare(
      "SELECT * FROM routine_steps WHERE user_id = ? ORDER BY routine_type, step_order, id",
    )
    .all(userId) as RawStepRow[];
  return {
    morning: rows.filter((r) => r.routine_type === "morning"),
    evening: rows.filter((r) => r.routine_type === "evening"),
  };
}

function getStep(id: number, userId: number): RoutineStepRow | null {
  const row = getDb()
    .prepare("SELECT * FROM routine_steps WHERE id = ? AND user_id = ? LIMIT 1")
    .get(id, userId) as RawStepRow | undefined;
  return row ?? null;
}

export function addRoutineStep(userId: number, input: RoutineStepInput): RoutineStepRow | null {
  const db = getDb();

  let productName = input.product_name?.trim() || null;
  let category = input.category?.trim() || null;

  if (input.product_id !== undefined) {
    const product = db
      .prepare("SELECT name, category FROM products WHERE id = ? AND user_id = ? LIMIT 1")
      .get(input.product_id, userId) as { name: string; category: string } | undefined;
    if (!product) return null;
    productName = product.name;
    category = product.category;
  }

  if (!productName) return null;

  const stepOrder =
    input.step_order !== undefined && Number.isInteger(input.step_order) && input.step_order >= 1
      ? input.step_order
      : ((db
          .prepare(
            "SELECT MAX(step_order) AS m FROM routine_steps WHERE user_id = ? AND routine_type = ?",
          )
          .get(userId, input.routine_type) as { m: number | null }).m ?? 0) + 1;

  const info = db
    .prepare(
      `INSERT INTO routine_steps (user_id, routine_type, product_id, product_name, category, step_order, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      userId,
      input.routine_type,
      input.product_id ?? null,
      productName,
      category ?? "其他",
      stepOrder,
      input.notes ?? null,
    );
  return getStep(info.lastInsertRowid as number, userId);
}

export function updateRoutineStep(
  userId: number,
  id: number,
  patch: { step_order?: number; notes?: string | null; product_name?: string; category?: string },
): RoutineStepRow | null {
  const db = getDb();
  if (!getStep(id, userId)) return null;

  const sets: string[] = [];
  const params: unknown[] = [];
  if (patch.step_order !== undefined && Number.isInteger(patch.step_order) && patch.step_order >= 1) {
    sets.push("step_order = ?");
    params.push(patch.step_order);
  }
  if (patch.notes !== undefined) {
    sets.push("notes = ?");
    params.push(patch.notes);
  }
  if (patch.product_name !== undefined && patch.product_name.trim()) {
    sets.push("product_name = ?");
    params.push(patch.product_name.trim());
  }
  if (patch.category !== undefined && patch.category.trim()) {
    sets.push("category = ?");
    params.push(patch.category.trim());
  }
  if (sets.length === 0) return getStep(id, userId);

  db.prepare(`UPDATE routine_steps SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).run(
    ...params,
    id,
    userId,
  );
  return getStep(id, userId);
}

export function deleteRoutineStep(userId: number, id: number): boolean {
  const info = getDb()
    .prepare("DELETE FROM routine_steps WHERE id = ? AND user_id = ?")
    .run(id, userId);
  return info.changes > 0;
}

/** Swap the step_order of two steps (↑/↓ reorder). Both must exist. */
export function swapStepOrder(userId: number, idA: number, idB: number): boolean {
  const db = getDb();
  const a = getStep(idA, userId);
  const b = getStep(idB, userId);
  if (!a || !b) return false;
  const tx = db.transaction(() => {
    // step_order has no unique constraint, but avoid a transient collision anyway
    db.prepare("UPDATE routine_steps SET step_order = -1 WHERE id = ?").run(a.id);
    db.prepare("UPDATE routine_steps SET step_order = ? WHERE id = ?").run(a.step_order, b.id);
    db.prepare("UPDATE routine_steps SET step_order = ? WHERE id = ?").run(b.step_order, a.id);
  });
  tx();
  return true;
}

/** Idempotent completion mark; one row per (user, routine_type, date). */
export function completeRoutine(
  userId: number,
  routineType: "morning" | "evening",
  date = todayStr(),
): { created: boolean } {
  const db = getDb();
  const info = db
    .prepare(
      `INSERT OR IGNORE INTO routine_completions (user_id, routine_type, completion_date)
       VALUES (?, ?, ?)`,
    )
    .run(userId, routineType, date);
  return { created: info.changes > 0 };
}

/**
 * Consecutive-day streak for a routine type. Lenient about today: if today
 * isn't completed yet the streak counts from yesterday, so an unbroken
 * run isn't zeroed before the user logs tonight's routine.
 */
export function getRoutineStreak(userId: number, routineType: "morning" | "evening"): number {
  const rows = getDb()
    .prepare(
      `SELECT completion_date FROM routine_completions
       WHERE user_id = ? AND routine_type = ? ORDER BY completion_date DESC`,
    )
    .all(userId, routineType) as { completion_date: string }[];

  const dates = new Set(rows.map((r) => r.completion_date));
  const today = todayStr();
  let check = dates.has(today) ? today : daysBefore(today, 1);
  let streak = 0;
  while (dates.has(check)) {
    streak += 1;
    check = daysBefore(check, 1);
  }
  return streak;
}

export function isRoutineCompletedToday(
  userId: number,
  routineType: "morning" | "evening",
): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM routine_completions
       WHERE user_id = ? AND routine_type = ? AND completion_date = ? LIMIT 1`,
    )
    .get(userId, routineType, todayStr());
  return row !== undefined;
}

export function getRecentCompletions(userId: number, days = 28): RoutineCompletionRow[] {
  const from = daysBefore(todayStr(), days);
  return getDb()
    .prepare(
      `SELECT id, routine_type, completion_date FROM routine_completions
       WHERE user_id = ? AND completion_date >= ? ORDER BY completion_date DESC`,
    )
    .all(userId, from) as RawCompletionRow[];
}
