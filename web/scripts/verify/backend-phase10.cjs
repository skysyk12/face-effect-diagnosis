/**
 * 后端 Phase 10（深度分析）Playwright 验证 —— AI 周报卡 + PhotoCompare AI 对比
 * + ComparisonCard 持久化渲染 + sqlite v6。
 * 铁律：不截图读图，只断言 DOM innerText / DB 行。
 * 前置：dev server 运行中；curl 链路已造出 comparison #1（照片1→11）与本周周报。
 */
const { chromium } = require("/usr/local/lib/node_modules/playwright");
const path = require("path");
const { execSync } = require("child_process");

const WEB = "/Users/sunyongkang/Downloads/personal_hobby&study/AI大模型/AI agnets/面部效果诊断/web";
const DB_PATH = path.resolve(WEB, "../data/dermaguard.db");
const BASE = "http://localhost:3000";
const EXEC =
  process.env.HOME +
  "/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

const CONV_TITLE = "照片对比验证会话";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`);
}

(async () => {
  // 给含 compare_photos 结果的会话 18 一个可定位标题
  execSync(`sqlite3 "${DB_PATH}" "UPDATE conversations SET title='${CONV_TITLE}' WHERE id=18;"`);

  const browser = await chromium.launch({ executablePath: EXEC, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  // ---- 1. insights 页 AI 周报卡 ----
  await page.goto(`${BASE}/insights`, { waitUntil: "networkidle" });
  await page.waitForSelector("text=AI 周报", { timeout: 15000 });
  const mainText = () => page.evaluate(() => document.querySelector("main")?.innerText ?? "");

  check("周报卡标题渲染", true);
  const t1 = await mainText();
  check("周报内容含诚实降级（记录 X/7 天）", /记录\s*\d+\/7\s*天|仅记录\s*\d+\/7/.test(t1),
    t1.match(/(仅)?记录\s*\d+\/7\s*天/)?.[0] ?? "未找到");
  check(
    "重新生成按钮存在",
    await page.locator("button, [role='button'], div", { hasText: "重新生成本周周报" }).first().isVisible().catch(() => false),
  );

  // ---- 2. photos 对比视图：AI 对比按钮 + 生成结果卡 ----
  await page.goto(`${BASE}/insights?tab=photos`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.locator("button", { hasText: "对比" }).first().click();
  await page.waitForSelector("text=变化摘要", { timeout: 10000 });

  // 之前默认 2026-01-19（HEIC legacy，libvips 解不了）→ 换成 2026-01-18（JPEG）
  await page.locator("select").first().selectOption("2026-01-18");
  await page.waitForTimeout(600);

  const compareBtn = page
    .locator("text=/AI 对比分析/")
    .first();
  check("AI 对比分析按钮渲染", await compareBtn.isVisible());

  await compareBtn.click();
  // 真实 vision 调用，最多等 90s。两种合法结果：可比（overall 徽章 + ⚠ caveats）
  // 或可比性硬校验拒绝（"不适合直接对比"警告卡）——本测试照片构图差异大，后者即
  // 计划要求的"侧别/朝向不一致走 comparable 警告"对抗案例。
  const outcome = await Promise.race([
    page
      .waitForFunction(
        () => {
          const t = document.querySelector("main")?.innerText ?? "";
          const okPath = /(好转|加重|稳定|不明确)/.test(t) && t.includes("⚠");
          const warnPath = t.includes("不适合直接对比");
          return okPath || warnPath;
        },
        undefined,
        { timeout: 90000 },
      )
      .then(() => "ok"),
    page
      .waitForSelector("text=/AI 对比失败|无法查看图片|视觉对比失败/", { timeout: 90000 })
      .then(() => "error"),
  ]).catch(() => "timeout");
  if (outcome !== "ok") {
    const errText = await mainText();
    check("AI 对比结果卡渲染", false, `outcome=${outcome}; ${errText.slice(-200)}`);
    await browser.close();
    process.exit(1);
  }
  const t2 = await mainText();
  if (t2.includes("不适合直接对比")) {
    check("AI 对比结果卡：comparable=false 警告（对抗案例）", true,
      "部位/朝向不一致被硬校验拦截");
    check("警告卡含原因与建议", /不一致/.test(t2) && t2.includes("同一侧脸"));
  } else {
    check("AI 对比结果卡渲染（overall 徽章 + caveats）", true,
      t2.match(/(好转|加重|稳定|不明确)/)?.[0] ?? "");
    check("结果卡含 narrative 或 findings", /泛红|痘痘/.test(t2));
  }

  // ---- 3. 会话内 ComparisonCard 持久化渲染 ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  const clicked = await page.evaluate((title) => {
    const rows = Array.from(document.querySelectorAll(".w-56 .group"));
    for (const row of rows) {
      const t = row.querySelector(".truncate");
      if (t && t.textContent.includes(title)) {
        const r = row.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }
    }
    return null;
  }, CONV_TITLE);
  if (clicked) {
    await page.mouse.click(clicked.x, clicked.y);
    await page.waitForTimeout(2500);
  }
  check(`找到并打开会话「${CONV_TITLE}」`, !!clicked);

  const t3 = await mainText();
  check(
    "ComparisonCard 持久化渲染（照片对比 + 徽章 + ⚠）",
    t3.includes("照片对比") && /(好转|加重|稳定|不明确)/.test(t3) && t3.includes("⚠"),
  );
  check(
    "对比卡含前后日期与 delta 指标",
    /2026-01-18/.test(t3) && /2026-03-06/.test(t3) && /→/.test(t3),
  );

  check("pageerror = 0", pageErrors.length === 0, pageErrors[0] || "");

  await browser.close();

  // ---- 4. sqlite v6 schema ----
  const Database = require(path.join(WEB, "node_modules/better-sqlite3"));
  const db = new Database(DB_PATH, { readonly: true });
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('photo_comparisons','weekly_reports')")
    .all()
    .map((r) => r.name);
  check(
    "photo_comparisons + weekly_reports 表存在",
    tables.includes("photo_comparisons") && tables.includes("weekly_reports"),
    tables.join(","),
  );
  const v6 = db.prepare("SELECT name FROM schema_migrations WHERE version = 6").get();
  check("schema_migrations 已记录 v6", !!v6, v6 ? v6.name : "");
  const cmpCount = db.prepare("SELECT COUNT(*) AS c FROM photo_comparisons").get().c;
  const rptCount = db.prepare("SELECT COUNT(*) AS c FROM weekly_reports").get().c;
  check("对比与周报均有落库行", cmpCount >= 1 && rptCount >= 1, `comparisons=${cmpCount} reports=${rptCount}`);
  db.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} 通过`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
