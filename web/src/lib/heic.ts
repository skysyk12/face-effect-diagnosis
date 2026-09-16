/**
 * Client-side HEIC → JPEG conversion (iPhones shoot HEIC; browsers can't
 * display it and we want the stored file to be JPEG). Falls back to the
 * original file when conversion fails so the server can try.
 */
export async function convertHeicIfNeeded(file: File): Promise<File> {
  const isHeic =
    /\.hei[cf]$/i.test(file.name) ||
    file.type === "image/heic" ||
    file.type === "image/heif";
  if (!isHeic) return file;
  try {
    const mod = await import("heic2any");
    const heic2any = ((mod as unknown as { default?: unknown }).default ??
      mod) as (opts: { blob: Blob; toType: string; quality: number }) => Promise<Blob>;
    const blob = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
    const newName = file.name.replace(/\.hei[cf]$/i, ".jpeg");
    return new File([blob], newName, { type: "image/jpeg" });
  } catch {
    return file; // let the server try its best
  }
}
