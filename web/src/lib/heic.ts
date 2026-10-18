/**
 * HEIC uploads are sent to the server as-is: the server converts them with
 * macOS `sips`, which is more reliable than browser-side heic2any (it fails
 * on several iPhone HEIC variants) and — critically — preserves EXIF, so
 * the capture date survives. heic2any re-encodes via canvas and strips
 * EXIF, which used to make every browser-converted upload fall back to the
 * upload-day date.
 */
export async function convertHeicIfNeeded(file: File): Promise<File> {
  return file;
}
