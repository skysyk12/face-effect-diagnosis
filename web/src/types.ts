export interface LogRow {
  id: number;
  user_id: number | null;
  date: string;
  redness_score: number | null;
  acne_count: number | null;
  sleep_hours: number | null;
  diet_tags: string[];
  skin_notes: string | null;
  photo_ids: number[];
  created_at: string | null;
  updated_at: string | null;
}

/** Analysis result attached to a photo row (photos.analysis_json). */
export interface PhotoAnalysis {
  redness: number;
  acne_count: number;
  summary: string;
  analyzed_by: string;
  analyzed_at: string;
}

export interface PhotoRow {
  id: number;
  user_id: number;
  log_id: number | null;
  log_date: string;
  /** relative to the project root, e.g. "images/2026-01-18_left_x.jpeg" */
  file_path: string;
  side: "left" | "right" | "unknown";
  source: "upload" | "legacy" | "agent";
  /** 日期来源：exif=拍摄时间；fallback=EXIF 缺失兜底为上传日（待用户确认）；user=用户确认 */
  date_source: "exif" | "fallback" | "user";
  analysis: PhotoAnalysis | null;
  created_at: string | null;
}

export interface PhotoEntry {
  id?: number;
  date: string;
  path: string;
  side: string;
  /** 优先取照片 AI 分析，其次当日日志；都没有为 null（显示"未分析"，不假装是 0） */
  redness: number | null;
  acne: number | null;
}


export interface ArchiveEvent {
  source: string;
  key_points: string;
  created_at: string;
  key_points_obj: Record<string, unknown>;
}

export interface SkinLogInput {
  log_date: string;
  redness_score: number;
  acne_count: number;
  sleep_hours: number;
  diet_tags: string[];
  skin_notes: string;
  user_id: number | null;
}

// ===== Products / Routine (schema v4) =====

export interface ProductRow {
  id: number;
  user_id: number;
  name: string;
  brand: string | null;
  category: string;
  date_started: string | null;
  is_active: boolean;
  price: number | null;
  ingredients: string | null;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface RoutineStepRow {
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

export interface RoutineCompletionRow {
  id: number;
  routine_type: "morning" | "evening";
  completion_date: string;
}

/** GET /api/insights payload — all analytics computed server-side. */
export interface InsightsPayload {
  days: number;
  summary: {
    avgRedness: number | null;
    avgAcne: number | null;
    avgSleep: number | null;
    totalEntries: number;
    /** recent half vs older half of the window (positive = worse) */
    rednessTrend: { delta: number; direction: "up" | "down" | "flat" } | null;
    acneTrend: { delta: number; direction: "up" | "down" | "flat" } | null;
  };
  /** ascending by date; 3-point rolling mean of redness */
  series: {
    date: string;
    redness: number | null;
    acne: number | null;
    sleep: number | null;
    rednessMA: number | null;
  }[];
  /** low ≤3 / mid ≤6 / high >6 — all three buckets always present */
  distribution: { level: "低" | "中" | "高"; count: number }[];
  correlations: {
    sleepRedness: { r: number | null; points: { sleep: number; redness: number; date: string }[] };
    sleepAcne: { r: number | null; points: { sleep: number; acne: number; date: string }[] };
  } | null;
  /** per diet-tag average metrics on the days that tag was logged */
  triggers: {
    tag: string;
    avgRedness: number | null;
    avgAcne: number | null;
    count: number;
  }[];
  /** exactly 28 cells, Monday-start weeks, ending on the current week's Sunday */
  calendar: { date: string; status: "logged" | "missed" | "future" | "today" }[];
}

