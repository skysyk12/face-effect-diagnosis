/**
 * Tolerant JSON extraction from model output: strict parse first, then
 * substring extraction between the first { and last }. Shared by the
 * vision helpers (text.ts) and the memory extractor (Phase 9).
 */
export function parseLooseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
  } catch {
    /* fall through to substring extraction */
  }
  try {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}") + 1;
    if (start >= 0 && end > start) {
      const parsed = JSON.parse(text.slice(start, end));
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    }
  } catch {
    /* give up */
  }
  return null;
}
