import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import exifr from "exifr";
import sharp from "sharp";
import { IMAGES_DIR, LUMINA_ROOT, resolveImagePath } from "./paths";

/**
 * Image utilities — port of utils/image_utils.py plus the upload
 * handling that lived in ui_home.process_quick_capture.
 *
 * HEIC: the frontend converts HEIC → JPEG with heic2any before upload;
 * when that fails (e.g. some iPhone HEIC variants) the server falls back
 * to macOS `sips` in saveUploadWithMeta, since libvips cannot decode
 * HEIC for display or vision analysis.
 */

const execFileAsync = promisify(execFile);

/** Convert a HEIC/HEIF buffer to JPEG via macOS `sips`. Returns null on failure. */
async function heicToJpegBuffer(buffer: Buffer, tag: string): Promise<Buffer | null> {
  const inPath = path.join(IMAGES_DIR, `heic_conv_${tag}.heic`);
  const outPath = path.join(IMAGES_DIR, `heic_conv_${tag}.jpeg`);
  try {
    fs.writeFileSync(inPath, buffer);
    await execFileAsync(
      "sips",
      ["-s", "format", "jpeg", inPath, "--out", outPath],
      { timeout: 30_000 },
    );
    return fs.readFileSync(outPath);
  } catch {
    return null;
  } finally {
    fs.rmSync(inPath, { force: true });
    fs.rmSync(outPath, { force: true });
  }
}

/** Extract the capture date from EXIF (DateTimeOriginal, fallback CreateDate/DateTime). */
export async function getImageTakenDate(buffer: Buffer): Promise<string | null> {
  try {
    const data = (await exifr.parse(buffer, [
      "DateTimeOriginal",
      "CreateDate",
      "ModifyDate",
    ])) as Record<string, unknown> | undefined;
    if (!data) return null;
    const candidates = [data.DateTimeOriginal, data.CreateDate, data.ModifyDate];
    for (const c of candidates) {
      if (c instanceof Date && !Number.isNaN(c.getTime())) {
        const y = c.getFullYear();
        const m = String(c.getMonth() + 1).padStart(2, "0");
        const d = String(c.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      }
    }
  } catch {
    /* no EXIF */
  }
  return null;
}

/** Read an image, downscale to max 1024px, re-encode as JPEG, return base64. */
export async function encodeImageToBase64(imagePath: string): Promise<string | null> {
  try {
    if (!fs.existsSync(imagePath)) return null;
    const buffer = await sharp(imagePath)
      .rotate() // honor EXIF orientation
      .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    return buffer.toString("base64");
  } catch {
    // e.g. HEIC that libvips cannot decode
    return null;
  }
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "_").trim() || "photo";
}

export interface SavedUpload {
  tempPath: string;
  finalPath: string;
  date: string;
  /** exif=来自拍摄时间；fallback=EXIF 缺失兜底为上传当天（日期待用户确认） */
  dateSource: "exif" | "fallback";
  side: string;
  originalName: string;
}

/**
 * Save an uploaded photo: write to a temp file, read the EXIF capture
 * date, detect the cheek side from the filename, then rename to the
 * canonical `<date>_<side>_<name>` form inside images/.
 */
export async function saveUploadWithMeta(
  buffer: Buffer,
  originalName: string,
  today: string,
): Promise<SavedUpload> {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  let cleanName = sanitizeFilename(originalName);

  // EXIF date is read from the original buffer first (works for JPEG/PNG).
  let exifDate = await getImageTakenDate(buffer);

  // Server-side HEIC fallback: libvips cannot decode HEIC, so convert via
  // macOS `sips` to keep the stored file analyzable and displayable. exifr
  // cannot parse the HEIC container either, but sips preserves EXIF in the
  // converted JPEG — so re-read the date from the converted buffer.
  let body = buffer;
  if (/\.hei[cf]$/i.test(cleanName)) {
    const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const converted = await heicToJpegBuffer(buffer, tag);
    if (converted) {
      body = converted;
      cleanName = cleanName.replace(/\.hei[cf]$/i, ".jpeg");
      exifDate ??= await getImageTakenDate(converted);
    }
  }

  const tempPath = path.join(IMAGES_DIR, `temp_${cleanName}`);
  fs.writeFileSync(tempPath, body);

  const targetDate = exifDate ?? today;

  let side = "unknown";
  const lower = cleanName.toLowerCase();
  if (lower.includes("left")) side = "left";
  else if (lower.includes("right")) side = "right";

  const finalPath = path.join(IMAGES_DIR, `${targetDate}_${side}_${cleanName}`);
  fs.renameSync(tempPath, finalPath);

  return {
    tempPath,
    finalPath,
    date: targetDate,
    dateSource: exifDate ? "exif" : "fallback",
    side,
    originalName: cleanName,
  };
}

/**
 * Rename a stored photo to the canonical `<date>_<side>_<name>` form after
 * its date and/or side changed. Returns the new root-relative path, or null
 * when nothing changed / the rename failed (caller keeps the old path).
 */
export function renamePhotoFile(
  photo: { file_path: string; log_date: string; side: string },
  newDate: string,
  newSide: string,
): string | null {
  const abs = resolveImagePath(photo.file_path);
  if (!abs) return null;
  const base = path.basename(abs);
  const prefix = `${photo.log_date}_${photo.side}_`;
  const namePart = base.startsWith(prefix) ? base.slice(prefix.length) : base;
  const ext = path.extname(namePart);
  const stem = namePart.slice(0, namePart.length - ext.length);
  const dir = path.dirname(abs);

  let candidate = path.join(dir, `${newDate}_${newSide}_${stem}${ext}`);
  let n = 2;
  while (candidate !== abs && fs.existsSync(candidate)) {
    candidate = path.join(dir, `${newDate}_${newSide}_${stem}_${n}${ext}`);
    n += 1;
  }
  if (candidate === abs) return null; // 没变，无需改名
  try {
    fs.renameSync(abs, candidate);
    return path.relative(LUMINA_ROOT, candidate).split(path.sep).join("/");
  } catch {
    return null;
  }
}

/** Delete a stored photo file; missing files are fine (idempotent). */
export function deleteImageFile(relPath: string): void {
  const abs = resolveImagePath(relPath);
  if (abs) fs.rmSync(abs, { force: true });
}
