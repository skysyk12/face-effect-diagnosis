/**
 * 后端 Phase 9（长期记忆）Playwright 验证 —— profile 记忆分区 UI + sqlite v5。
 * 铁律：不截图读图，只断言 DOM innerText / DB 行。
 * 前置：dev server 运行中；DB 已有 curl 链路造出的记忆 #1(plan 海边) #2(episode 刺痛)。
 */
const { chromium } = require("/usr/local/lib/node_modules/playwright");
const path = require("path");

const WEB = "/Users/sunyongkang/Downloads/personal_hobby&study/AI大模型/AI agnets/面部效果诊断/web";
const DB_PATH = path.resolve(WEB, "../data/dermaguard.db");
const BASE = "http://localhost:3000";
const EXEC =
  process.env.HOME +
  "/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

const MANUAL_TEXT = "验证脚本手动添加：用户对硬水敏感，偏好温和洁面";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXEC, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  // ---- 1. profile 记忆分区渲染 ----
  await page.goto(`${BASE}/profile`, { waitUntil: "networkidle" });
  await page.waitForSelector('section[aria-label="长期记忆"]', { timeout: 15000 });
  const region = page.locator('section[aria-label="长期记忆"]');

  check("profile 页渲染「长期记忆」分区", await region.locator("text=长期记忆").first().isVisible());

  // 分组：计划组含海边记忆，经历组含刺痛记忆（作用域限在记忆分区内，避开档案 chip 区同名 section）
  const planSection = region.locator('section[aria-label="计划"]');
  const episodeSection = region.locator('section[aria-label="经历"]');
  check(
    "「计划」分组含海边出差记忆",
    (await planSection.count()) === 1 && (await planSection.innerText()).includes("海边"),
  );
  check(
    "「经历」分组含酒精刺痛记忆",
    (await episodeSection.count()) === 1 && (await episodeSection.innerText()).includes("刺痛"),
  );
  check("来源标签「AI 记住」渲染", (await region.locator("text=AI 记住").count()) >= 2);

  const manualRow = () => region.locator("div.border-line", { hasText: "硬水" }).first();

  // ---- 2. 手动添加 ----
  await region.locator('select[aria-label="记忆分类"]').selectOption("preference");
  await region.locator('input[placeholder*="手动记一条"]').fill(MANUAL_TEXT);
  await region.locator('[title="添加记忆"]').click();
  await manualRow().waitFor({ state: "visible", timeout: 8000 });
  const prefSection = region.locator('section[aria-label="偏好"]');
  check(
    "手动添加记忆出现在「偏好」分组且来源为手动添加",
    (await prefSection.count()) === 1 &&
      (await prefSection.innerText()).includes("硬水") &&
      (await prefSection.innerText()).includes("手动添加"),
  );

  // ---- 3. 归档 → 已归档视图 → 恢复 ----
  await manualRow().locator('[title="归档（已过时）"]').click();
  await page.waitForTimeout(700);
  check("归档后活跃视图不再显示该记忆", (await region.locator("text=硬水").count()) === 0);

  await region.locator("text=查看已归档").click();
  await manualRow().waitFor({ state: "visible", timeout: 8000 });
  check("已归档视图显示该记忆", true);
  check(
    "手动添加输入框在归档视图隐藏",
    (await region.locator('input[placeholder*="手动记一条"]').count()) === 0,
  );

  await manualRow().locator('[title="恢复为活跃"]').click();
  await page.waitForTimeout(700);
  check("恢复后归档视图不再显示", (await region.locator("text=硬水").count()) === 0);

  await region.locator("text=查看活跃记忆").click();
  await manualRow().waitFor({ state: "visible", timeout: 8000 });
  check("恢复后活跃视图重新显示", true);

  // ---- 4. 删除（软删，归档视图也不可见） ----
  await manualRow().locator('[title="删除"]').click();
  await page.waitForTimeout(700);
  check("删除后活跃视图移除", (await region.locator("text=硬水").count()) === 0);
  await region.locator("text=查看已归档").click();
  await page.waitForTimeout(900);
  check("软删记忆在归档视图也不可见", (await region.locator("text=硬水").count()) === 0);

  check("pageerror = 0", pageErrors.length === 0, pageErrors[0] || "");

  await browser.close();

  // ---- 5. sqlite v5 schema ----
  const Database = require(path.join(WEB, "node_modules/better-sqlite3"));
  const db = new Database(DB_PATH, { readonly: true });
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type IN ('table','index') AND name LIKE '%memor%'")
    .all()
    .map((r) => r.name);
  check(
    "memories 表与索引存在",
    tables.includes("memories") && tables.includes("idx_memories_lookup"),
    tables.join(","),
  );
  const v5 = db.prepare("SELECT name FROM schema_migrations WHERE version = 5").get();
  check("schema_migrations 已记录 v5", !!v5, v5 ? v5.name : "");
  const deletedCount = db.prepare("SELECT COUNT(*) AS c FROM memories WHERE status = 'deleted'").get().c;
  check("软删行保留在表内（status=deleted）", deletedCount >= 1, `deleted=${deletedCount}`);
  db.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} 通过`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
