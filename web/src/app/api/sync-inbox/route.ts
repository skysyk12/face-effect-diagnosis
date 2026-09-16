import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getPrimaryUserId, updateLogHealthData } from "@/lib/db";
import { DATA_DIR } from "@/lib/paths";

export const runtime = "nodejs";

/**
 * Port of utils/sync_manager.py — scans an inbox folder for health-data
 * JSON files ({ date, sleep_hours }), writes them to the logs table and
 * archives the files. Inbox resolution order:
 *   1. LUMINA_INBOX_DIR env var
 *   2. iCloud Drive ~/Library/Mobile Documents/com~apple~CloudDocs/DermaGuard/inbox
 *   3. <project>/data/inbox
 */
function resolveInboxDir(): string {
  const fromEnv = process.env.LUMINA_INBOX_DIR;
  if (fromEnv) return path.resolve(fromEnv);

  const icloud = path.join(
    process.env.HOME ?? "",
    "Library/Mobile Documents/com~apple~CloudDocs/DermaGuard/inbox",
  );
  if (fs.existsSync(path.dirname(icloud))) return icloud;

  return path.join(DATA_DIR, "inbox");
}

export async function POST() {
  const userId = getPrimaryUserId();

  const inboxDir = resolveInboxDir();
  const processedDir = path.join(DATA_DIR, "processed");
  fs.mkdirSync(inboxDir, { recursive: true });
  fs.mkdirSync(processedDir, { recursive: true });

  const messages: { text: string; error: boolean }[] = [];
  let jsonFiles: string[] = [];
  try {
    jsonFiles = fs
      .readdirSync(inboxDir)
      .filter((f) => f.toLowerCase().endsWith(".json"))
      .map((f) => path.join(inboxDir, f));
  } catch {
    return NextResponse.json({ messages: [] });
  }

  for (const filePath of jsonFiles) {
    const fileName = path.basename(filePath);
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      const data = JSON.parse(raw) as { date?: string; sleep_hours?: number | string };

      if (data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) && data.sleep_hours !== undefined) {
        const sleepHours = Number(data.sleep_hours);
        if (!Number.isFinite(sleepHours)) throw new Error("invalid sleep_hours");

        updateLogHealthData(data.date, sleepHours, userId);
        messages.push({ text: `Synced health data for ${data.date}`, error: false });

        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        fs.renameSync(filePath, path.join(processedDir, `${stamp}_${fileName}`));
      } else {
        messages.push({ text: `Skipped ${fileName}: missing date or sleep_hours`, error: true });
      }
    } catch (e) {
      messages.push({
        text: `Error processing ${fileName}: ${e instanceof Error ? e.message : String(e)}`,
        error: true,
      });
    }
  }

  return NextResponse.json({ messages });
}
