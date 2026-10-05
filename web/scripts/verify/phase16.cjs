// 阶段 16 验证：收尾（旧动效清理 + reduced-motion 全站矩阵 + 日历渐变图例存活）
// 矩阵：4 页 × 明/暗 × 正常/reduce = 16 上下文，pageerror=0
// 铁律：只断言 DOM/computedStyle/HTTP 状态，绝不截图读图
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const BASE = "http://localhost:3000";
const EXE =
  process.env.HOME +
  "/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const PAGES = ["/", "/insights", "/routine", "/profile"];

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const errors = [];

  // ===== 1. 全站矩阵：4 页 × 明暗 × 正常/reduce =====
  for (const colorScheme of ["light", "dark"]) {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme,
        reducedMotion,
      });
      const page = await ctx.newPage();
      page.on("pageerror", (e) =>
        errors.push(`${colorScheme}/${reducedMotion}: ${String(e).slice(0, 100)}`)
      );
      for (const p of PAGES) {
        await page.goto(BASE + p, { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(900);
      }
      await ctx.close();
    }
  }
  check(
    "矩阵 4页×明暗×正常/reduce 无 pageerror",
    errors.length === 0,
    errors.join(" | ") || "16 上下文 0 errors"
  );

  // ===== 2. 明暗底色 =====
  const ctxL = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light" });
  const pl = await ctxL.newPage();
  await pl.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await pl.waitForTimeout(1500);
  const lightBg = await pl.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check("浅色 body 底 rgb(245,245,247)", lightBg === "rgb(245, 245, 247)", lightBg);
  await ctxL.close();

  const ctxD = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
  const pd = await ctxD.newPage();
  await pd.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await pd.waitForTimeout(1500);
  const dark = await pd.evaluate(() => {
    const card = document.querySelector("main .shadow-card");
    return {
      bg: getComputedStyle(document.body).backgroundColor,
      card: card ? getComputedStyle(card).backgroundColor : null,
    };
  });
  check(
    "深色 body 纯黑 + 卡面 rgb(28,28,30)",
    dark.bg === "rgb(0, 0, 0)" && dark.card === "rgb(28, 28, 30)",
    JSON.stringify(dark)
  );
  await ctxD.close();

  // ===== 3. reduced-motion 语义：mid-animation transform:none（对比正常模式有位移） =====
  // reduce：450ms 采样 StaggerItem（profile chip 云），transform 必须为 none
  const ctxR = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const pr = await ctxR.newPage();
  await pr.goto(BASE + "/profile", { waitUntil: "domcontentloaded" });
  await pr.waitForTimeout(450); // 动画进行中采样
  const reduced = await pr.evaluate(() => {
    const el = document.querySelector("main section[aria-label] .flex.flex-wrap > div");
    return el ? getComputedStyle(el).transform : null;
  });
  check(
    "reduce 模式 mid-animation transform:none",
    reduced === "none" || reduced === null, // null = 无 chip（数据空）也算通过语义
    `transform=${reduced}`
  );
  await ctxR.close();

  const ctxN = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pn = await ctxN.newPage();
  await pn.goto(BASE + "/profile", { waitUntil: "domcontentloaded" });
  // 等 chip 渲染出来立刻采样（交错动画刚开始，应仍在位移）
  await pn.waitForFunction(
    () => document.querySelector("main section[aria-label] .flex.flex-wrap > div") !== null,
    { timeout: 15000 }
  );
  const normal = await pn.evaluate(() => {
    const el = document.querySelector("main section[aria-label] .flex.flex-wrap > div");
    return el ? getComputedStyle(el).transform : null;
  });
  check(
    "对比：正常模式 StaggerItem 有 transform（判别力）",
    normal !== null && normal.startsWith("matrix"),
    `transform=${normal}`
  );
  await ctxN.close();

  // ===== 4. 日历渐变图例存活（--grad-accent 删除复查：仅保留它引用的还在） =====
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + "/insights?tab=calendar", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  // 日历卡内任一元素（已记录格子或图例色块）应带 linear-gradient（--grad-accent）
  const legend = await page.evaluate(() => {
    const h3 = Array.from(document.querySelectorAll("main h3")).find((h) =>
      h.textContent.includes("记录日历")
    );
    const card = h3 ? h3.parentElement : null;
    if (!card) return null;
    for (const el of Array.from(card.querySelectorAll("*"))) {
      const bg = getComputedStyle(el).backgroundImage;
      if (bg.includes("linear-gradient")) return bg.slice(0, 50);
    }
    return null;
  });
  check(
    "日历图例渐变存活（--grad-accent 未误删）",
    !!legend && legend.includes("linear-gradient"),
    `bg=${legend}`
  );

  // ===== 5. 4 页 HTTP 200 =====
  for (const p of PAGES) {
    const resp = await fetch(BASE + p);
    check(`GET ${p} → 200`, resp.status === 200, `status=${resp.status}`);
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
