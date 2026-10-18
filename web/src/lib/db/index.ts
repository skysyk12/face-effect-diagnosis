import Database from "better-sqlite3";
import fs from "fs";
import { DATA_DIR, DB_PATH } from "../paths";
import { daysBefore, todayStr } from "../dates";
import { runMigrations } from "./migrations";
import type { LogRow, PhotoAnalysis, PhotoRow } from "@/types";

/**
 * Data layer. v2 of the schema (see migrations.ts): photos are a
 * first-class table, logs no longer carry image columns, and writes go
 * through upsertLog which only touches the fields actually provided —
 * no more redness=5 / acne=0 / sleep=7.0 fallback pollution.
 */

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    dbInstance = new Database(DB_PATH);
    dbInstance.pragma("journal_mode = WAL");
    dbInstance.pragma("foreign_keys = ON");
    runMigrations(dbInstance);
  }
  return dbInstance;
}

// ===== Users =====

/**
 * The account system was removed — the app now runs single-user.
 * All existing data belongs to the first registered user (id 1),
 * so every read/write is scoped to that primary user id to keep
 * the legacy logs, photos and archive visible.
 */
export function getPrimaryUserId(): number {
  const row = getDb()
    .prepare("SELECT id FROM users ORDER BY id LIMIT 1")
    .get() as { id: number } | undefined;
  return row ? row.id : 1;
}

export function hasUsers(): boolean {
  const row = getDb().prepare("SELECT 1 FROM users LIMIT 1").get();
  return row !== undefined;
}

export function registerUser(
  username: string,
  passwordHash: string,
): { ok: boolean; message: string } {
  const clean = (username || "").trim();
  if (!clean || !passwordHash) {
    return { ok: false, message: "Username and password are required." };
  }
  try {
    getDb()
      .prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)")
      .run(clean, passwordHash);
    return { ok: true, message: "Account created successfully." };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("UNIQUE")) return { ok: false, message: "Username already exists." };
    return { ok: false, message: `Registration failed: ${msg}` };
  }
}

export function verifyUser(username: string, passwordHash: string): boolean {
  const clean = (username || "").trim();
  if (!clean || !passwordHash) return false;
  const row = getDb()
    .prepare("SELECT 1 FROM users WHERE username = ? AND password_hash = ? LIMIT 1")
    .get(clean, passwordHash);
  return row !== undefined;
}

export function getUserByUsername(username: string): { id: number; username: string } | null {
  const clean = (username || "").trim();
  if (!clean) return null;
  const row = getDb()
    .prepare("SELECT id, username FROM users WHERE username = ? LIMIT 1")
    .get(clean) as { id: number; username: string } | undefined;
  return row ?? null;
}

// ===== User archive (cross-session memory) =====

export function getUserArchive(userId: number | null): Record<string, unknown> {
  if (!userId) return {};
  const row = getDb()
    .prepare("SELECT profile_json FROM user_archives WHERE user_id = ? LIMIT 1")
    .get(userId) as { profile_json: string | null } | undefined;
  if (!row?.profile_json) return {};
  try {
    const data = JSON.parse(row.profile_json);
    if (data && typeof data === "object") return data as Record<string, unknown>;
  } catch {
    /* fallthrough */
  }
  return {};
}

export function upsertUserArchive(
  userId: number | null,
  profileUpdate: Record<string, unknown>,
  source = "agent",
  summary = "",
): void {
  if (!userId || !profileUpdate || typeof profileUpdate !== "object") return;

  const existing = getUserArchive(userId);
  const merged: Record<string, unknown> = { ...existing };

  for (const [k, v] of Object.entries(profileUpdate)) {
    if (v === null || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    if (Array.isArray(v)) {
      const old = merged[k];
      let list: unknown[] = Array.isArray(old) ? [...old] : old ? [old] : [];
      const seen = new Set(
        list.map((x) => String(x).trim()).filter((s) => s !== ""),
      );
      for (const item of v) {
        const txt = String(item).trim();
        if (txt && !seen.has(txt)) {
          list.push(txt);
          seen.add(txt);
        }
      }
      merged[k] = list;
    } else {
      merged[k] = v;
    }
  }

  const profileJson = JSON.stringify(merged);
  const db = getDb();
  const row = db.prepare("SELECT id FROM user_archives WHERE user_id = ? LIMIT 1").get(userId);
  if (row) {
    db.prepare(
      "UPDATE user_archives SET profile_json = ?, last_summary = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
    ).run(profileJson, summary || "", userId);
  } else {
    db.prepare(
      "INSERT INTO user_archives (user_id, profile_json, last_summary) VALUES (?, ?, ?)",
    ).run(userId, profileJson, summary || "");
  }
  db.prepare(
    "INSERT INTO user_archive_events (user_id, source, key_points) VALUES (?, ?, ?)",
  ).run(userId, source, JSON.stringify(profileUpdate));
}

export function getUserArchiveEvents(userId: number | null, limit = 20) {
  if (!userId) return [];
  const rows = getDb()
    .prepare(
      "SELECT source, key_points, created_at FROM user_archive_events WHERE user_id = ? ORDER BY id DESC LIMIT ?",
    )
    .all(userId, limit) as { source: string; key_points: string; created_at: string }[];

  return rows.map((row) => {
    let obj: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(row.key_points || "{}");
      if (parsed && typeof parsed === "object") obj = parsed as Record<string, unknown>;
    } catch {
      /* keep {} */
    }
    return { ...row, key_points_obj: obj };
  });
}

// ===== Logs =====

/** Parse a diet_tags cell (JSON array string or comma-separated) into tags. */
export function parseDietTags(raw: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* fallthrough */
    }
    return [];
  }
  return trimmed ? trimmed.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

interface RawLogRow {
  id: number;
  user_id: number | null;
  date: string;
  redness_score: number | null;
  acne_count: number | null;
  sleep_hours: number | null;
  diet_tags: string | null;
  skin_notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

function attachPhotoIds(db: Database.Database, logs: LogRow[]): LogRow[] {
  if (logs.length === 0) return logs;
  const stmt = db.prepare("SELECT id FROM photos WHERE log_id = ? ORDER BY id");
  for (const log of logs) {
    const rows = stmt.all(log.id) as { id: number }[];
    log.photo_ids = rows.map((r) => r.id);
  }
  return logs;
}

function toLogRow(raw: RawLogRow): LogRow {
  return { ...raw, diet_tags: parseDietTags(raw.diet_tags), photo_ids: [] };
}

function findLogRow(
  db: Database.Database,
  logDate: string,
  userId: number | null,
): RawLogRow | undefined {
  return (
    (userId
      ? db.prepare("SELECT * FROM logs WHERE date = ? AND user_id = ?").get(logDate, userId)
      : db.prepare("SELECT * FROM logs WHERE date = ? AND user_id IS NULL").get(logDate)) as
      | RawLogRow
      | undefined
  );
}

export interface LogUpsertInput {
  date: string;
  user_id: number | null;
  redness_score?: number | null;
  acne_count?: number | null;
  sleep_hours?: number | null;
  /** merged (deduplicated) into the existing diet_tags */
  triggers?: string[];
  /** appended to existing notes unless replace_notes is true */
  notes?: string;
  replace_notes?: boolean;
}

export interface LogUpsertResult {
  log: LogRow;
  created: boolean;
  updatedFields: string[];
}

/**
 * Upsert a daily log. Only the fields actually provided are written —
 * absent fields keep their existing values (or stay NULL on insert).
 * This is the single write path for logs; the hardcoded fallbacks of the
 * old quicklog route (redness=5 / acne=0 / sleep=7.0) are gone by design.
 */
export function upsertLog(input: LogUpsertInput): LogUpsertResult {
  const db = getDb();
  const existing = findLogRow(db, input.date, input.user_id);
  const updatedFields: string[] = [];

  if (existing) {
    const sets: string[] = [];
    const params: unknown[] = [];

    const fieldMap: [keyof LogUpsertInput, string][] = [
      ["redness_score", "redness_score"],
      ["acne_count", "acne_count"],
      ["sleep_hours", "sleep_hours"],
    ];
    for (const [inputKey, column] of fieldMap) {
      const value = input[inputKey];
      if (value !== undefined && value !== null) {
        sets.push(`${column} = ?`);
        params.push(value);
        updatedFields.push(column);
      }
    }

    if (input.triggers !== undefined && input.triggers.length > 0) {
      const merged = [...new Set([...parseDietTags(existing.diet_tags), ...input.triggers])];
      sets.push("diet_tags = ?");
      params.push(JSON.stringify(merged));
      updatedFields.push("diet_tags");
    }

    if (input.notes !== undefined && input.notes !== "") {
      const current = existing.skin_notes || "";
      const newNotes = input.replace_notes
        ? input.notes
        : current.includes(input.notes)
          ? current
          : `${current}\n${input.notes}`.trim();
      if (newNotes !== current) {
        sets.push("skin_notes = ?");
        params.push(newNotes);
        updatedFields.push("skin_notes");
      }
    }

    if (sets.length > 0) {
      sets.push("updated_at = CURRENT_TIMESTAMP");
      db.prepare(`UPDATE logs SET ${sets.join(", ")} WHERE id = ?`).run(...params, existing.id);
    }
    const row = findLogRow(db, input.date, input.user_id)!;
    return { log: attachPhotoIds(db, [toLogRow(row)])[0], created: false, updatedFields };
  }

  const info = db
    .prepare(
      `INSERT INTO logs (date, redness_score, acne_count, sleep_hours, diet_tags, skin_notes, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.date,
      input.redness_score ?? null,
      input.acne_count ?? null,
      input.sleep_hours ?? null,
      JSON.stringify(input.triggers ?? []),
      input.notes ?? "",
      input.user_id,
    );
  const row = db.prepare("SELECT * FROM logs WHERE id = ?").get(info.lastInsertRowid) as RawLogRow;
  const createdFields = ["date"];
  if (input.redness_score !== undefined && input.redness_score !== null) createdFields.push("redness_score");
  if (input.acne_count !== undefined && input.acne_count !== null) createdFields.push("acne_count");
  if (input.sleep_hours !== undefined && input.sleep_hours !== null) createdFields.push("sleep_hours");
  if (input.triggers?.length) createdFields.push("diet_tags");
  if (input.notes) createdFields.push("skin_notes");
  return {
    log: attachPhotoIds(db, [toLogRow(row)])[0],
    created: true,
    updatedFields: createdFields,
  };
}

export function getLogByDate(logDate: string, userId: number | null): LogRow | null {
  const db = getDb();
  const row = findLogRow(db, logDate, userId);
  return row ? attachPhotoIds(db, [toLogRow(row)])[0] : null;
}

/** Latest `limit` logs, newest first (legacy semantics of the days param). */
export function getLogs(limit = 30, userId: number | null = null): LogRow[] {
  const db = getDb();
  const rows = (
    userId
      ? db
          .prepare("SELECT * FROM logs WHERE user_id = ? ORDER BY date DESC LIMIT ?")
          .all(userId, limit)
      : db
          .prepare("SELECT * FROM logs WHERE user_id IS NULL ORDER BY date DESC LIMIT ?")
          .all(limit)
  ) as RawLogRow[];
  return attachPhotoIds(db, rows.map(toLogRow));
}

export interface LogRange {
  from?: string;
  to?: string;
  userId: number | null;
  limit?: number;
}

/** Logs within a date range (inclusive), newest first. */
export function getLogsInRange({ from, to, userId, limit = 30 }: LogRange): LogRow[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (userId !== undefined) {
    conditions.push(userId === null ? "user_id IS NULL" : "user_id = ?");
    if (userId !== null) params.push(userId);
  }
  if (from) {
    conditions.push("date >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("date <= ?");
    params.push(to);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT * FROM logs ${where} ORDER BY date DESC LIMIT ?`)
    .all(...params, limit) as RawLogRow[];
  return attachPhotoIds(db, rows.map(toLogRow));
}

export interface LogStats {
  window_days: number;
  log_count: number;
  avg_redness: number | null;
  avg_acne: number | null;
  avg_sleep: number | null;
  /** same-length window immediately before the current one */
  prev_avg_redness: number | null;
  prev_avg_acne: number | null;
  redness_trend: "up" | "down" | "flat" | null;
  acne_trend: "up" | "down" | "flat" | null;
  top_triggers: { tag: string; count: number }[];
}

/** Aggregated stats over the last N days for get_log_stats / trends. */
export function getLogStats(days = 30, userId: number | null = null): LogStats {
  const db = getDb();
  const today = todayStr();
  const windowStart = daysBefore(today, days);
  const prevStart = daysBefore(today, days * 2);

  const scope = userId === null ? "user_id IS NULL" : "user_id = ?";
  const scopeParams = userId === null ? [] : [userId];

  const avg = (from: string, to: string) =>
    db
      .prepare(
        `SELECT COUNT(*) as n,
                AVG(redness_score) as redness,
                AVG(acne_count) as acne,
                AVG(sleep_hours) as sleep
         FROM logs WHERE ${scope} AND date > ? AND date <= ?`,
      )
      .get(...scopeParams, from, to) as {
      n: number;
      redness: number | null;
      acne: number | null;
      sleep: number | null;
    };

  const cur = avg(windowStart, today);
  const prev = avg(prevStart, windowStart);

  const trend = (a: number | null, b: number | null): "up" | "down" | "flat" | null => {
    if (a === null || b === null) return null;
    if (a > b + 0.001) return "up";
    if (a < b - 0.001) return "down";
    return "flat";
  };

  const tagCounts = new Map<string, number>();
  const rows = db
    .prepare(`SELECT diet_tags FROM logs WHERE ${scope} AND date > ? AND date <= ?`)
    .all(...scopeParams, windowStart, today) as { diet_tags: string | null }[];
  for (const row of rows) {
    for (const tag of parseDietTags(row.diet_tags)) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  return {
    window_days: days,
    log_count: cur.n,
    avg_redness: cur.redness,
    avg_acne: cur.acne,
    avg_sleep: cur.sleep,
    prev_avg_redness: prev.redness,
    prev_avg_acne: prev.acne,
    redness_trend: trend(cur.redness, prev.redness),
    acne_trend: trend(cur.acne, prev.acne),
    top_triggers: [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  };
}

/**
 * Update or create a log entry with sleep data only, preserving other
 * fields. New rows are created with NULL metrics — no fallback values.
 */
export function updateLogHealthData(
  logDate: string,
  sleepHours: number,
  userId: number | null,
): void {
  upsertLog({ date: logDate, user_id: userId, sleep_hours: sleepHours });
}

// ===== Photos =====

export interface PhotoCreateInput {
  user_id: number;
  log_date: string;
  file_path: string;
  side: "left" | "right" | "unknown";
  source: "upload" | "legacy" | "agent";
  date_source?: "exif" | "fallback" | "user";
  log_id?: number | null;
}

interface RawPhotoRow {
  id: number;
  user_id: number;
  log_id: number | null;
  log_date: string;
  file_path: string;
  side: "left" | "right" | "unknown";
  source: "upload" | "legacy" | "agent";
  date_source: "exif" | "fallback" | "user";
  analysis_json: string | null;
  created_at: string | null;
}

function toPhotoRow(raw: RawPhotoRow): PhotoRow {
  let analysis: PhotoAnalysis | null = null;
  if (raw.analysis_json) {
    try {
      const parsed = JSON.parse(raw.analysis_json);
      if (parsed && typeof parsed === "object") analysis = parsed as PhotoAnalysis;
    } catch {
      /* leave null */
    }
  }
  return { ...raw, analysis };
}

/** Insert a photo row; deduplicates on file_path (UNIQUE). */
export function createPhoto(input: PhotoCreateInput): PhotoRow {
  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO photos (user_id, log_id, log_date, file_path, side, source, date_source)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.user_id,
    input.log_id ?? null,
    input.log_date,
    input.file_path,
    input.side,
    input.source,
    input.date_source ?? "exif",
  );
  const row = db
    .prepare("SELECT * FROM photos WHERE file_path = ? LIMIT 1")
    .get(input.file_path) as RawPhotoRow;
  return toPhotoRow(row);
}

export function getPhotoById(id: number): PhotoRow | null {
  const row = getDb()
    .prepare("SELECT * FROM photos WHERE id = ? LIMIT 1")
    .get(id) as RawPhotoRow | undefined;
  return row ? toPhotoRow(row) : null;
}

export interface PhotoListFilter {
  user_id?: number;
  date?: string;
  from?: string;
  to?: string;
  side?: "left" | "right" | "unknown";
  limit?: number;
}

export function listPhotos(filter: PhotoListFilter = {}): PhotoRow[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filter.user_id !== undefined) {
    conditions.push("user_id = ?");
    params.push(filter.user_id);
  }
  if (filter.date) {
    conditions.push("log_date = ?");
    params.push(filter.date);
  }
  if (filter.from) {
    conditions.push("log_date >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    conditions.push("log_date <= ?");
    params.push(filter.to);
  }
  if (filter.side) {
    conditions.push("side = ?");
    params.push(filter.side);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT * FROM photos ${where} ORDER BY log_date DESC, id DESC LIMIT ?`)
    .all(...params, filter.limit ?? 20) as RawPhotoRow[];
  return rows.map(toPhotoRow);
}

export function updatePhotoAnalysis(id: number, analysis: PhotoAnalysis): void {
  getDb()
    .prepare("UPDATE photos SET analysis_json = ? WHERE id = ?")
    .run(JSON.stringify(analysis), id);
}

/**
 * Correct a photo's date after the user confirms it (EXIF was missing).
 * Also updates file_path when the on-disk file was renamed to match.
 */
export function updatePhotoDate(id: number, logDate: string, filePath?: string): void {
  if (filePath) {
    getDb()
      .prepare("UPDATE photos SET log_date = ?, date_source = 'user', file_path = ? WHERE id = ?")
      .run(logDate, filePath, id);
  } else {
    getDb()
      .prepare("UPDATE photos SET log_date = ?, date_source = 'user' WHERE id = ?")
      .run(logDate, id);
  }
}

/** Link photo rows to a log (used by save_log's photo_ids parameter). */
export function attachPhotosToLog(photoIds: number[], logId: number): void {
  const db = getDb();
  const stmt = db.prepare("UPDATE photos SET log_id = ? WHERE id = ?");
  for (const id of photoIds) stmt.run(logId, id);
}

export function deletePhoto(id: number): boolean {
  const info = getDb().prepare("DELETE FROM photos WHERE id = ?").run(id);
  return info.changes > 0;
}

/** Correct the cheek side of a photo (left/right/unknown). */
export function updatePhotoSide(id: number, side: "left" | "right" | "unknown"): void {
  getDb().prepare("UPDATE photos SET side = ? WHERE id = ?").run(side, id);
}

/** Update only the stored file path (e.g. after a side-only rename). */
export function updatePhotoFilePath(id: number, filePath: string): void {
  getDb().prepare("UPDATE photos SET file_path = ? WHERE id = ?").run(filePath, id);
}
