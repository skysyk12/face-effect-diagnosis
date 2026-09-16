import fs from "fs";
import path from "path";
import { LUMINA_ROOT } from "./paths";

/**
 * Load the legacy .env from the project root (one level above web/).
 * Values already present in process.env (e.g. from web/.env.local,
 * which Next.js loads automatically) take precedence.
 */
function loadRootEnv(): Record<string, string> {
  const result: Record<string, string> = {};
  try {
    const raw = fs.readFileSync(path.join(LUMINA_ROOT, ".env"), "utf-8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      result[key] = value;
    }
  } catch {
    /* no root .env — fine */
  }
  return result;
}

const rootEnv = loadRootEnv();

export function getRuntimeValue(key: string): string | undefined {
  const fromProcess = process.env[key];
  if (fromProcess !== undefined && fromProcess !== "") return fromProcess;
  const fromFile = rootEnv[key];
  if (fromFile !== undefined && fromFile !== "") return fromFile;
  return undefined;
}
