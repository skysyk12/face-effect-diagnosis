import { getDb } from "./index";

/**
 * Phase 10 深度分析数据层：photo_comparisons（双图对比缓存）与
 * weekly_reports（AI 周报，按周幂等覆盖）。
 */

// ===== photo_comparisons =====

export type ComparisonOverall = "improved" | "worsened" | "stable" | "unclear";

export interface ComparisonMetric {
  before: number | null;
  after: number | null;
  delta: number | null;
}

/** result_json 的形状（AI 输出经校验后落库）。 */
export interface ComparisonResult {
  comparable: boolean;
  /** comparable=false 时的原因（部位/朝向不一致等） */
  reason?: string;
  overall: ComparisonOverall;
  metrics: {
    redness: ComparisonMetric;
    acne: ComparisonMetric;
  };
  findings: string[];
  /** 结论性叙述，≤120 字 */
  narrative: string;
  /** 光线/角度等混杂因素提示，必填 */
  caveats: string;
}

export interface PhotoComparisonRow {
  id: number;
  user_id: number;
  before_photo_id: number;
  after_photo_id: number;
  result: ComparisonResult;
  model: string;
  created_at: string | null;
}

function parseComparisonRow(r: Record<string, unknown>): PhotoComparisonRow | null {
  let result: ComparisonResult | null = null;
  try {
    result = JSON.parse(String(r.result_json)) as ComparisonResult;
  } catch {
    return null;
  }
  return {
    id: Number(r.id),
    user_id: Number(r.user_id),
    before_photo_id: Number(r.before_photo_id),
    after_photo_id: Number(r.after_photo_id),
    result,
    model: String(r.model),
    created_at: (r.created_at as string) ?? null,
  };
}

/** 缓存查询：同一对照片（顺序敏感）已对比过则返回。 */
export function getComparison(
  userId: number,
  beforePhotoId: number,
  afterPhotoId: number,
): PhotoComparisonRow | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM photo_comparisons
       WHERE user_id = ? AND before_photo_id = ? AND after_photo_id = ?`,
    )
    .get(userId, beforePhotoId, afterPhotoId) as Record<string, unknown> | undefined;
  return row ? parseComparisonRow(row) : null;
}

/** 写入/覆盖（UNIQUE(before,after) 冲突时整行替换，created_at 刷新）。 */
export function upsertComparison(input: {
  user_id: number;
  before_photo_id: number;
  after_photo_id: number;
  result: ComparisonResult;
  model: string;
}): PhotoComparisonRow {
  getDb()
    .prepare(
      `INSERT INTO photo_comparisons (user_id, before_photo_id, after_photo_id, result_json, model)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (before_photo_id, after_photo_id)
       DO UPDATE SET result_json = excluded.result_json,
                     model = excluded.model,
                     created_at = CURRENT_TIMESTAMP`,
    )
    .run(
      input.user_id,
      input.before_photo_id,
      input.after_photo_id,
      JSON.stringify(input.result),
      input.model,
    );
  return getComparison(input.user_id, input.before_photo_id, input.after_photo_id)!;
}

export function listComparisons(userId: number, limit = 20): PhotoComparisonRow[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM photo_comparisons WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    )
    .all(userId, limit) as Record<string, unknown>[];
  return rows.map(parseComparisonRow).filter((r): r is PhotoComparisonRow => r !== null);
}

// ===== weekly_reports =====

export interface WeeklyReportRow {
  id: number;
  user_id: number;
  week_start: string;
  content: string;
  model: string;
  log_days: number;
  created_at: string | null;
  updated_at: string | null;
}

/** 按周覆盖写入（UNIQUE(user_id, week_start)）。 */
export function upsertWeeklyReport(input: {
  user_id: number;
  week_start: string;
  content: string;
  model: string;
  log_days: number;
}): WeeklyReportRow {
  getDb()
    .prepare(
      `INSERT INTO weekly_reports (user_id, week_start, content, model, log_days)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, week_start)
       DO UPDATE SET content = excluded.content,
                     model = excluded.model,
                     log_days = excluded.log_days,
                     updated_at = CURRENT_TIMESTAMP`,
    )
    .run(input.user_id, input.week_start, input.content, input.model, input.log_days);
  return getDb()
    .prepare(`SELECT * FROM weekly_reports WHERE user_id = ? AND week_start = ?`)
    .get(input.user_id, input.week_start) as WeeklyReportRow;
}

export function getWeeklyReport(userId: number, weekStart: string): WeeklyReportRow | null {
  const row = getDb()
    .prepare(`SELECT * FROM weekly_reports WHERE user_id = ? AND week_start = ?`)
    .get(userId, weekStart) as WeeklyReportRow | undefined;
  return row ?? null;
}

export function listWeeklyReports(userId: number, limit = 12): WeeklyReportRow[] {
  return getDb()
    .prepare(`SELECT * FROM weekly_reports WHERE user_id = ? ORDER BY week_start DESC LIMIT ?`)
    .all(userId, limit) as WeeklyReportRow[];
}
