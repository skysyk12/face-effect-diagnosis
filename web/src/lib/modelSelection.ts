export interface ModelSelection {
  provider: string;
  model: string;
}

const STORAGE_KEY = "lumina:model";

export function getStoredModel(): ModelSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.provider === "string" && typeof parsed.model === "string") {
      return parsed as ModelSelection;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function storeModel(selection: ModelSelection): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  } catch {
    /* ignore */
  }
}
