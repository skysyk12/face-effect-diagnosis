import type Database from "better-sqlite3";
import path from "path";
import { LUMINA_ROOT } from "../paths";

/**
 * Versioned migrations, applied on boot by getDb() (see db/index.ts).
 * Each migration runs inside a transaction; applied versions are recorded
 * in schema_migrations. v1 is the original Streamlit-era schema (kept so
 * fresh databases follow the same history); v2 restructures logs and adds
 * the photos / conversations / messages tables; v4 rebuilds products with
 * user scoping and adds the routine_steps / routine_completions tables.
 */

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

function tableColumns(db: Database.Database, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
    (c) => c.name,
  );
}

/** "left" | "right" | "unknown" derived from a `<date>_<side>_<name>` filename. */
export function deriveSideFromFilename(filename: string): "left" | "right" | "unknown" {
  const base = filename.toLowerCase();
  for (const segment of base.split(/[_\s-]+/)) {
    if (segment === "left" || segment === "right") return segment;
  }
  if (base.includes("left")) return "left";
  if (base.includes("right")) return "right";
  return "unknown";
}

/** Store paths relative to the project root when possible. */
function normalizeStoredPath(p: string): string {
  if (path.isAbsolute(p)) {
    const rel = path.relative(LUMINA_ROOT, p);
    if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) return rel.split(path.sep).join("/");
  }
  return p.split(path.sep).join("/");
}

const V1_DDL = `
  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    date DATE NOT NULL,
    redness_score INTEGER,
    acne_count INTEGER,
    sleep_hours REAL,
    diet_tags TEXT,
    skin_notes TEXT,
    image_path_left TEXT,
    image_path_right TEXT,
    extra_images TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    ingredients TEXT,
    date_started DATE,
    active_status BOOLEAN DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_archives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    profile_json TEXT,
    last_summary TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS user_archive_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    source TEXT,
    key_points TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
`;

const V2_DDL = `
  CREATE TABLE photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    log_id INTEGER REFERENCES logs(id) ON DELETE SET NULL,
    log_date DATE NOT NULL,
    file_path TEXT NOT NULL UNIQUE,
    side TEXT NOT NULL DEFAULT 'unknown' CHECK (side IN ('left','right','unknown')),
    source TEXT NOT NULL DEFAULT 'upload' CHECK (source IN ('upload','legacy','agent')),
    analysis_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX idx_photos_date ON photos(user_id, log_date);

  CREATE TABLE conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '新对话',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user','assistant','tool')),
    content TEXT NOT NULL DEFAULT '',
    tool_calls_json TEXT,
    tool_call_id TEXT,
    tool_name TEXT,
    photo_ids_json TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX idx_messages_conv ON messages(conversation_id, id);
`;

interface LegacyLogRow {
  id: number;
  user_id: number | null;
  date: string;
  image_path?: string | null;
  image_path_left?: string | null;
  image_path_right?: string | null;
  extra_images?: string | null;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "initial streamlit-era schema",
    up: (db) => {
      db.exec(V1_DDL);
      // Column migrations for pre-existing databases (mirrors old initSchema)
      const columns = tableColumns(db, "logs");
      for (const col of ["image_path_left", "image_path_right", "extra_images", "user_id"]) {
        if (!columns.includes(col)) {
          db.exec(`ALTER TABLE logs ADD COLUMN ${col} TEXT`);
        }
      }
    },
  },
  {
    version: 2,
    name: "ai-native restructure: photos table, rebuilt logs, conversations",
    up: (db) => {
      // Rebuild logs without the image columns (SQLite cannot drop columns).
      // The legacy table is kept as logs_legacy — a natural backup.
      db.exec("ALTER TABLE logs RENAME TO logs_legacy");
      db.exec(`
        CREATE TABLE logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          date DATE NOT NULL,
          redness_score INTEGER,
          acne_count INTEGER,
          sleep_hours REAL,
          diet_tags TEXT,
          skin_notes TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE UNIQUE INDEX idx_logs_user_date ON logs(user_id, date);
      `);
      db.exec(V2_DDL);
      db.exec(`
        INSERT INTO logs (id, user_id, date, redness_score, acne_count, sleep_hours,
                          diet_tags, skin_notes, created_at, updated_at)
        SELECT id, user_id, date, redness_score, acne_count, sleep_hours,
               diet_tags, skin_notes, created_at, created_at
        FROM logs_legacy
      `);

      // Backfill photos from the legacy image columns. Rows are inserted even
      // when the file is missing (the /api/images route 404s gracefully), and
      // dirty values (e.g. redness=70) are preserved faithfully — migration
      // moves data, it does not clean it.
      const legacyColumns = tableColumns(db, "logs_legacy");
      const hasOldImagePath = legacyColumns.includes("image_path");
      const rows = db
        .prepare(
          `SELECT id, user_id, date${
            hasOldImagePath ? ", image_path" : ""
          }, image_path_left, image_path_right, extra_images FROM logs_legacy`,
        )
        .all() as LegacyLogRow[];

      const insertPhoto = db.prepare(
        `INSERT OR IGNORE INTO photos (user_id, log_id, log_date, file_path, side, source)
         VALUES (?, ?, ?, ?, ?, 'legacy')`,
      );

      for (const row of rows) {
        const candidates: { p: string | null | undefined; side: "left" | "right" | "unknown" }[] = [
          { p: row.image_path_left, side: "left" },
          { p: row.image_path_right, side: "right" },
        ];
        if (row.extra_images) {
          try {
            const extras = JSON.parse(row.extra_images);
            if (Array.isArray(extras)) {
              for (const e of extras) {
                if (typeof e === "string" && e.trim()) {
                  candidates.push({ p: e, side: deriveSideFromFilename(path.basename(e)) });
                }
              }
            }
          } catch {
            /* malformed extras — skip */
          }
        }
        if (hasOldImagePath && row.image_path) {
          candidates.push({ p: row.image_path, side: deriveSideFromFilename(path.basename(row.image_path)) });
        }

        for (const { p, side } of candidates) {
          if (!p || !p.trim()) continue;
          insertPhoto.run(row.user_id ?? 1, row.id, row.date, normalizeStoredPath(p.trim()), side);
        }
      }
    },
  },
  {
    version: 3,
    name: "unify single-user ownership",
    up: (db) => {
      // The app is single-user; legacy NULL-user log rows are invisible to
      // user-scoped queries. Claim them for the primary user (first users
      // row, matching getPrimaryUserId). Dates are distinct so the
      // UNIQUE(user_id, date) index cannot conflict.
      db.exec(`UPDATE logs SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL`);
    },
  },
  {
    version: 4,
    name: "products restructure + routine steps/completions",
    up: (db) => {
      // The v1 products table has no user_id and lacks the brand/category/
      // notes/price/is_active columns. Rename it (logs_legacy convention)
      // and recreate with the full schema, backfilling for correctness.
      db.exec("ALTER TABLE products RENAME TO products_legacy");
      db.exec(`
        CREATE TABLE products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          brand TEXT,
          category TEXT NOT NULL DEFAULT '其他',
          date_started DATE,
          is_active INTEGER NOT NULL DEFAULT 1,
          price REAL,
          ingredients TEXT,
          notes TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX idx_products_user ON products(user_id, is_active);
      `);
      db.exec(`
        INSERT INTO products (user_id, name, category, date_started, is_active, ingredients)
        SELECT (SELECT MIN(id) FROM users), name, '其他', date_started,
               COALESCE(active_status, 1), ingredients
        FROM products_legacy
      `);

      // The Python era lazily created routines / routine_completions (no
      // user_id, products linked by name string). They may or may not exist
      // depending on DB history — rename when present, then create the new
      // schema: routine_steps carries a real product FK plus denormalized
      // name/category so free-text steps survive product deletion.
      const tableExists = (t: string) =>
        db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t) !==
        undefined;
      if (tableExists("routines")) db.exec("ALTER TABLE routines RENAME TO routines_legacy");
      if (tableExists("routine_completions"))
        db.exec("ALTER TABLE routine_completions RENAME TO routine_completions_legacy");

      db.exec(`
        CREATE TABLE routine_steps (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          routine_type TEXT NOT NULL CHECK (routine_type IN ('morning','evening')),
          product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
          product_name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT '其他',
          step_order INTEGER NOT NULL DEFAULT 1,
          notes TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX idx_routine_steps_lookup ON routine_steps(user_id, routine_type, step_order);

        CREATE TABLE routine_completions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          routine_type TEXT NOT NULL CHECK (routine_type IN ('morning','evening')),
          completion_date DATE NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, routine_type, completion_date)
        );
      `);

      if (tableExists("routines_legacy")) {
        db.exec(`
          INSERT INTO routine_steps (user_id, routine_type, product_name, category, step_order, notes)
          SELECT (SELECT MIN(id) FROM users), routine_type, product_name, category, step_order, notes
          FROM routines_legacy
        `);
      }
      if (tableExists("routine_completions_legacy")) {
        db.exec(`
          INSERT OR IGNORE INTO routine_completions (user_id, routine_type, completion_date)
          SELECT (SELECT MIN(id) FROM users), routine_type, completion_date
          FROM routine_completions_legacy
        `);
      }
    },
  },
  {
    version: 5,
    name: "long-term memories",
    up: (db) => {
      // Phase 9: cross-conversation memory. kind = 五分类；source 区分
      // Agent 主动记（save_memory 工具）/ turn 后自动提取 / 手动添加；
      // status 支持软删与"被新记忆取代"（superseded），均不物理删除。
      db.exec(`
        CREATE TABLE memories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          kind TEXT NOT NULL CHECK (kind IN ('fact','preference','episode','insight','plan')),
          content TEXT NOT NULL,
          tags TEXT NOT NULL DEFAULT '[]',
          source TEXT NOT NULL DEFAULT 'extractor' CHECK (source IN ('agent','extractor','manual')),
          source_ref TEXT,
          importance INTEGER NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded','deleted')),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX idx_memories_lookup ON memories(user_id, status, importance, updated_at);
      `);
    },
  },
  {
    version: 6,
    name: "photo comparisons + weekly reports",
    up: (db) => {
      // Phase 10: 深度分析。photo_comparisons 双图 AI 对比结果缓存
      //（UNIQUE(before,after) 命中即复用，refresh 时整行覆盖）；
      // weekly_reports AI 周报按周幂等覆盖（UNIQUE(user,week_start)）。
      db.exec(`
        CREATE TABLE photo_comparisons (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          before_photo_id INTEGER NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
          after_photo_id INTEGER NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
          result_json TEXT NOT NULL,
          model TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (before_photo_id, after_photo_id)
        );
        CREATE INDEX idx_photo_comparisons_user ON photo_comparisons(user_id, created_at);

        CREATE TABLE weekly_reports (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          week_start TEXT NOT NULL,
          content TEXT NOT NULL,
          model TEXT NOT NULL,
          log_days INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (user_id, week_start)
        );
      `);
    },
  },
  {
    version: 7,
    name: "photos date_source",
    up: (db) => {
      // 照片日期来源：exif=EXIF 拍摄时间；fallback=EXIF 缺失兜底为上传当天
      // （agent 应主动问用户实际日期）；user=用户口头确认后用 set_photo_date 更正。
      db.exec(`
        ALTER TABLE photos ADD COLUMN date_source TEXT NOT NULL DEFAULT 'exif'
          CHECK (date_source IN ('exif','fallback','user'));
      `);
    },
  },
];

/** Apply all pending migrations inside transactions. */
export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    const run = db.transaction(() => migration.up(db));
    run();
    db.prepare("INSERT INTO schema_migrations (version, name) VALUES (?, ?)").run(
      migration.version,
      migration.name,
    );
  }
}
