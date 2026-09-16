import fs from "fs";
import path from "path";
import exifr from "exifr";
import sharp from "sharp";
import { IMAGES_DIR } from "./paths";

/**
 * Image utilities — port of utils/image_utils.py plus the upload
 * handling that lived in ui_home.process_quick_capture.
 *
 * HEIC: browsers cannot display HEIC, so the frontend converts HEIC
 * files to JPEG with heic2any before uploading. One legacy HEIC file
 * may exist in the photo library from the Python era; serving it will
 * gracefully fail with a placeholder.
 */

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

  const cleanName = sanitizeFilename(originalName);
  const tempPath = path.join(IMAGES_DIR, `temp_${cleanName}`);
  fs.writeFileSync(tempPath, buffer);

  const exifDate = await getImageTakenDate(buffer);
  const targetDate = exifDate ?? today;

  let side = "unknown";
  const lower = cleanName.toLowerCase();
  if (lower.includes("left")) side = "left";
  else if (lower.includes("right")) side = "right";

  const finalPath = path.join(IMAGES_DIR, `${targetDate}_${side}_${cleanName}`);
  fs.renameSync(tempPath, finalPath);

  return { tempPath, finalPath, date: targetDate, side, originalName: cleanName };
}
