// 阶段 14 验证：洞察页（StatCard CountUp / tab 内容 FadeUp / 图表 InView /
// PhotoGrid 交错 / PhotoCard 弹簧 / Lightbox 开关）
// 铁律：只断言 DOM/computedStyle/HTTP 状态，绝不截图读图
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const BASE = "http://localhost:3000";
const EXE =
  process.env.HOME +
  "/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));

  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });

  // ===== 1. StatCard CountUp：数据渲染后立刻采样 vs 稳定后采样 =====
  await page.waitForFunction(
    () => {
      const grid = document.querySelector("main .mb-6.grid.grid-cols-2");
      return grid && grid.children.length === 4 && grid.textContent.includes("记录条数");
    },
    { timeout: 15000 }
  );
  const sampleA = await page.evaluate(() => {
    const grid = document.querySelector("main .mb-6.grid.grid-cols-2");
    return Array.from(grid.children).map((c) => c.textContent.replace(/\s+/g, ""));
  });
  await page.waitForTimeout(1800);
  const sampleB = await page.evaluate(() => {
    const grid = document.querySelector("main .mb-6.grid.grid-cols-2");
    return Array.from(grid.children).map((c) => c.textContent.replace(/\s+/g, ""));
  });
  const countupHappened = sampleA.some((v, i) => v !== sampleB[i]);
  check(
    "StatCard 数字滚动（早期采样 ≠ 终值）",
    countupHappened,
    `A=${JSON.stringify(sampleA)} B=${JSON.stringify(sampleB)}`
  );
  const finalOk = sampleB.every((t) => /\d/.test(t));
  check("StatCard 终值全部含数字（单位 suffix 保留）", finalOk, JSON.stringify(sampleB));

  // ===== 2. 趋势 tab 图表 SVG 数（InView 包装不破坏 recharts） =====
  const trendSvgs = await page.evaluate(
    () => document.querySelectorAll("main svg.recharts-surface").length
  );
  check("趋势 tab 图表 SVG ≥ 3", trendSvgs >= 3, `svg=${trendSvgs}`);

  // ===== 3. 切 tab → 内容 FadeUp（motion inline style） =====
  // 先切「全部」范围：30 天内记录太少时相关性会回退到提示卡（需要 ≥3 条记录）
  await page.locator('[role="tab"]:has-text("全部")').first().click();
  await page.waitForTimeout(2000);
  await page.locator('[role="tab"]:has-text("相关性")').first().click();
  await page.waitForTimeout(150); // FadeUp 进行中
  const fade = await page.evaluate(() => {
    // 饮食触发因素卡恒存在（有无相关性数据都在），用它做锚点
    const h3 = Array.from(document.querySelectorAll("main h3")).find((h) =>
      h.textContent.includes("饮食触发因素")
    );
    if (!h3) return { found: false };
    let el = h3;
    while (el && !(el.getAttribute("style") || "").length) el = el.parentElement;
    return { found: true, style: el ? (el.getAttribute("style") || "").slice(0, 80) : null };
  });
  check(
    "切 tab 内容 FadeUp（motion inline style）",
    fade.found && !!fade.style,
    JSON.stringify(fade)
  );
  await page.waitForTimeout(1200);
  const corr = await page.evaluate(() => ({
    svgs: document.querySelectorAll("main svg.recharts-surface").length,
    fallback: document.querySelector("main")?.textContent.includes("需要至少 3 条") ?? false,
  }));
  check(
    "相关性 tab 内容渲染（散点 SVG ≥ 2，或数据不足回退卡）",
    corr.svgs >= 2 || corr.fallback,
    JSON.stringify(corr)
  );

  // ===== 4. 照片 tab：网格交错 + PhotoCard 弹簧 + Lightbox =====
  await page.locator('[role="tab"]:has-text("照片")').first().click();
  await page.waitForTimeout(2000);
  const grid = await page.evaluate(() => {
    const g = document.querySelector("main .grid.grid-cols-2.sm\\:grid-cols-3");
    if (!g) return { found: false, text: document.querySelector("main")?.textContent.slice(0, 40) };
    const kids = Array.from(g.children);
    return {
      found: true,
      count: kids.length,
      withStyle: kids.filter((k) => (k.getAttribute("style") || "").length > 0).length,
      cardHoverable: (g.querySelector("[class*='hover:shadow-lift']") !== null),
    };
  });
  check(
    "PhotoGrid 前 N 项交错（StaggerItem inline style）",
    grid.found && grid.count > 0 && grid.withStyle >= Math.min(grid.count, 3),
    JSON.stringify(grid)
  );
  check("PhotoCard hoverable（hover:shadow-lift）", grid.found && grid.cardHoverable === true);

  if (grid.found && grid.count > 0) {
    // 点第一张卡 → Lightbox 打开
    const firstCard = await page.evaluate(() => {
      const g = document.querySelector("main .grid.grid-cols-2.sm\\:grid-cols-3");
      const r = g.children[0].getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    });
    await page.mouse.click(firstCard.x, firstCard.y);
    await page.waitForTimeout(700);
    const lb = await page.evaluate(() => {
      const d = document.querySelector("dialog[open]");
      return { open: !!d, hasImg: d ? !!d.querySelector("img") : false };
    });
    check("Lightbox 打开（dialog[open] 含大图）", lb.open && lb.hasImg, JSON.stringify(lb));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    const lbGone = await page.evaluate(() => !document.querySelector("dialog[open]"));
    check("Lightbox Esc 关闭（含退出动画）", lbGone === true);
  } else {
    check("照片网格存在（有照片可测 Lightbox）", false, "无照片或网格未渲染");
  }

  // ===== 5. 日历 tab 渲染 + 4 页 200 + 无 pageerror =====
  await page.locator('[role="tab"]:has-text("日历")').first().click();
  await page.waitForTimeout(1200);
  const cal = await page.evaluate(() => {
    const main = document.querySelector("main");
    return main && (main.textContent.includes("已记录") || main.querySelector("svg, table, [class*='grid']") !== null);
  });
  check("日历 tab 渲染", !!cal);

  for (const p of ["/", "/insights", "/routine", "/profile"]) {
    const resp = await fetch(BASE + p);
    check(`GET ${p} → 200`, resp.status === 200, `status=${resp.status}`);
  }
  check("全程无 pageerror", errors.length === 0, errors.join(" | ") || "0 errors");

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
