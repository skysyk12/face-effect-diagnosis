import { getDb } from "./index";

/**
 * Long-term memory store (Phase 9). 不用向量/embedding——单用户百条量级，
 * 标签 + 类型 + 重要度 + 时间 + LIKE 足够；档案注入已证明此量级文本注入有效。
 */

export type MemoryKind = "fact" | "preference" | "episode" | "insight" | "plan";
export type MemorySource = "agent" | "extractor" | "manual";
export type MemoryStatus = "active" | "superseded" | "deleted";

export interface MemoryRow {
  id: number;
  user_id: number;
  kind: MemoryKind;
  content: string;
  tags: string[];
  source: MemorySource;
  source_ref: string | null;
  importance: number;
  status: MemoryStatus;
  created_at: string;
  updated_at: string;
}

interface DbMemoryRow extends Omit<MemoryRow, "tags"> {
  tags: string;
}

function toMemoryRow(row: DbMemoryRow): MemoryRow {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags);
    if (Array.isArray(parsed)) tags = parsed.map((t) => String(t).trim()).filter(Boolean);
  } catch {
    /* leave empty */
  }
  return { ...row, tags };
}

/** 归一化用于去重匹配：小写 + 去空白与标点。 */
function normalizeContent(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function clampImportance(v: unknown, fallback = 3): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(5, Math.round(n)));
}

export interface AddMemoryInput {
  user_id: number;
  kind: MemoryKind;
  content: string;
  tags?: string[];
  source: MemorySource;
  source_ref?: string | null;
  importance?: number;
}

/**
 * 写入记忆，归一化去重：内容归一化相同，或一方包含另一方且标签有交集 →
 * 视为同一记忆，合并（importance +1 封顶 5、标签取并集、保留更长内容、
 * 刷新 updated_at），返回 merged:true。
 */
export function addMemory(input: AddMemoryInput): { memory: MemoryRow; merged: boolean } {
  const db = getDb();
  const content = input.content.trim();
  const norm = normalizeContent(content);
  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 8);

  const existing = db
    .prepare("SELECT * FROM memories WHERE user_id = ? AND status = 'active'")
    .all(input.user_id) as DbMemoryRow[];

  for (const row of existing) {
    const rowNorm = normalizeContent(row.content);
    if (!rowNorm || !norm) continue;
    const exact = rowNorm === norm;
    const containment = rowNorm.includes(norm) || norm.includes(rowNorm);
    const rowTags = toMemoryRow(row).tags;
    const tagHit = tags.some((t) => rowTags.includes(t));
    if (exact || (containment && (tagHit || row.kind === input.kind))) {
      const mergedTags = [...new Set([...rowTags, ...tags])].slice(0, 8);
      const longer = content.length > row.content.length ? content : row.content;
      db.prepare(
        `UPDATE memories
         SET importance = MIN(5, importance + 1), tags = ?, content = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
      ).run(JSON.stringify(mergedTags), longer, row.id);
      return { memory: getMemoryById(row.id, input.user_id)!, merged: true };
    }
  }

  const info = db
    .prepare(
      `INSERT INTO memories (user_id, kind, content, tags, source, source_ref, importance)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.user_id,
      input.kind,
      content,
      JSON.stringify(tags),
      input.source,
      input.source_ref ?? null,
      clampImportance(input.importance),
    );
  return { memory: getMemoryById(info.lastInsertRowid as number, input.user_id)!, merged: false };
}

export function getMemoryById(id: number, userId: number): MemoryRow | null {
  const row = getDb()
    .prepare("SELECT * FROM memories WHERE id = ? AND user_id = ?")
    .get(id, userId) as DbMemoryRow | undefined;
  return row ? toMemoryRow(row) : null;
}

export function listMemories(
  userId: number,
  opts: { status?: MemoryStatus; kind?: MemoryKind; limit?: number } = {},
): MemoryRow[] {
  const conds = ["user_id = ?"];
  const params: unknown[] = [userId];
  if (opts.status) {
    conds.push("status = ?");
    params.push(opts.status);
  } else {
    conds.push("status != 'deleted'");
  }
  if (opts.kind) {
    conds.push("kind = ?");
    params.push(opts.kind);
  }
  const limit = opts.limit ?? 200;
  const rows = getDb()
    .prepare(
      `SELECT * FROM memories WHERE ${conds.join(" AND ")}
       ORDER BY importance DESC, updated_at DESC LIMIT ?`,
    )
    .all(...params, limit) as DbMemoryRow[];
  return rows.map(toMemoryRow);
}

export function searchMemories(
  userId: number,
  opts: { keyword?: string; kind?: MemoryKind; limit?: number } = {},
): MemoryRow[] {
  const conds = ["user_id = ?", "status = 'active'"];
  const params: unknown[] = [userId];
  if (opts.kind) {
    conds.push("kind = ?");
    params.push(opts.kind);
  }
  if (opts.keyword?.trim()) {
    conds.push("(content LIKE ? OR tags LIKE ?)");
    const kw = `%${opts.keyword.trim()}%`;
    params.push(kw, kw);
  }
  const rows = getDb()
    .prepare(
      `SELECT * FROM memories WHERE ${conds.join(" AND ")}
       ORDER BY importance DESC, updated_at DESC LIMIT ?`,
    )
    .all(...params, opts.limit ?? 20) as DbMemoryRow[];
  return rows.map(toMemoryRow);
}

export function setMemoryStatus(id: number, userId: number, status: MemoryStatus): boolean {
  const info = getDb()
    .prepare("UPDATE memories SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?")
    .run(status, id, userId);
  return info.changes > 0;
}

export function supersedeMemory(id: number, userId: number): boolean {
  return setMemoryStatus(id, userId, "superseded");
}

/**
 * 注入 system prompt 的记忆挑选：评分 = importance×2 + 近期性 + 与 userText
 * 的标签/内容命中，取 top N。单用户量级小，全量打分即可。
 */
export function getActiveMemoriesForPrompt(
  userId: number,
  userText: string,
  limit = 10,
): MemoryRow[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM memories WHERE user_id = ? AND status = 'active'
       ORDER BY updated_at DESC LIMIT 100`,
    )
    .all(userId) as DbMemoryRow[];
  const text = userText.toLowerCase();
  const now = Date.now();

  const scored = rows.map(toMemoryRow).map((m) => {
    let score = m.importance * 2;
    const ageDays = (now - new Date(m.updated_at.replace(" ", "T") + "Z").getTime()) / 86_400_000;
    if (ageDays <= 7) score += 4;
    else if (ageDays <= 30) score += 2;
    if (text) {
      if (m.tags.some((t) => t && text.includes(t.toLowerCase()))) score += 4;
      // 内容里的连续中文/英文片段命中（取前 12 字归一化做粗匹配）
      const frag = normalizeContent(m.content).slice(0, 12);
      if (frag.length >= 4 && normalizeContent(text).includes(frag)) score += 3;
    }
    return { m, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.m);
}
