import fs from "fs";
import path from "path";

/**
 * Lumina data root. The Next.js app lives in <project>/web, while the
 * SQLite database and photo library live in the project root
 * (data/dermaguard.db, images/). Override with LUMINA_ROOT if needed.
 */
export const LUMINA_ROOT = process.env.LUMINA_ROOT
  ? path.resolve(process.env.LUMINA_ROOT)
  : path.resolve(process.cwd(), "..");

export const DATA_DIR = path.join(LUMINA_ROOT, "data");
export const DB_PATH = path.join(DATA_DIR, "dermaguard.db");
export const IMAGES_DIR = path.join(LUMINA_ROOT, "images");

/**
 * Resolve an image path stored in the database.
 * Stored values are relative to the project root ("images/xxx.jpg"),
 * but older rows may contain absolute paths. Returns null if missing.
 */
export function resolveImagePath(p: string | null | undefined): string | null {
  if (!p) return null;
  const abs = path.isAbsolute(p) ? p : path.join(LUMINA_ROOT, p);
  try {
    if (fs.existsSync(abs)) return abs;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Resolve a user-supplied image path for serving, guarding against
 * path traversal. Only paths inside the images directory are allowed.
 */
export function resolveServableImagePath(p: string | null | undefined): string | null {
  if (!p) return null;
  const abs = path.isAbsolute(p) ? p : path.join(LUMINA_ROOT, p);
  const normalized = path.normalize(abs);
  if (!normalized.startsWith(IMAGES_DIR + path.sep) && normalized !== IMAGES_DIR) {
    return null;
  }
  if (!fs.existsSync(normalized) || !fs.statSync(normalized).isFile()) return null;
  return normalized;
}
