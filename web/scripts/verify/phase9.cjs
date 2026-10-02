// 阶段 9 验证：Apple 风设计令牌（中性色 / 阴影 / 纯净背景 / glass 收敛 / GlassCard 下线）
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

  // 1. 四页 HTTP 200
  for (const p of PAGES) {
    const resp = await fetch(BASE + p);
    check(`GET ${p} → 200`, resp.status === 200, `status=${resp.status}`);
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);

  // 2. 浅色：body 背景纯净（#f5f5f7，无背景图）
  const light = await page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    return { bg: cs.backgroundColor, img: cs.backgroundImage };
  });
  check(
    "浅色 body 背景 #f5f5f7 且无背景图（--grad-bg-mesh 已删）",
    light.bg === "rgb(245, 245, 247)" && light.img === "none",
    `bg=${light.bg} img=${light.img}`
  );

  // 3. 浅色中性色令牌值
  const lightTokens = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      surface: cs.getPropertyValue("--surface").trim(),
      ink: cs.getPropertyValue("--ink").trim(),
      line: cs.getPropertyValue("--line").trim(),
      shadow3: cs.getPropertyValue("--shadow-3").trim(),
    };
  });
  check(
    "浅色令牌：surface=白 / ink=#1d1d1f / line 0.07 / shadow-3 存在",
    lightTokens.surface === "#ffffff" &&
      lightTokens.ink === "#1d1d1f" &&
      lightTokens.line.includes("0.07") &&
      lightTokens.shadow3.includes("48px"),
    JSON.stringify(lightTokens)
  );

  // 4. 已删令牌不再存在（glow / mesh / glass-border / glass-shadow）
  const removed = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      glow: cs.getPropertyValue("--glow-soft").trim(),
      mesh: cs.getPropertyValue("--grad-bg-mesh").trim(),
      glassBorder: cs.getPropertyValue("--glass-border").trim(),
    };
  });
  check(
    "旧令牌已删除（--glow-soft / --grad-bg-mesh / --glass-border 均为空）",
    removed.glow === "" && removed.mesh === "" && removed.glassBorder === "",
    JSON.stringify(removed)
  );

  // 5. glass-card 类不再出现在任何元素上
  const glassCardCount = await page.evaluate(
    () => document.querySelectorAll(".glass-card").length
  );
  check("页面无 .glass-card 元素", glassCardCount === 0, `count=${glassCardCount}`);

  // 6. 深色：纯黑底 + elevate 卡片
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(400);
  const dark = await page.evaluate(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    const card = document.querySelector("main .rounded-\\[1\\.25rem\\], main [class*='shadow-card']");
    const cardBg = card ? getComputedStyle(card).backgroundColor : null;
    const cs = getComputedStyle(document.documentElement);
    return { bg, cardBg, surface: cs.getPropertyValue("--surface").trim() };
  });
  check(
    "深色 body 背景纯黑 #000",
    dark.bg === "rgb(0, 0, 0)",
    `bg=${dark.bg}`
  );
  check(
    "深色 surface=#1c1c1e（elevate 卡片令牌）",
    dark.surface === "#1c1c1e" && (dark.cardBg === null || dark.cardBg === "rgb(28, 28, 30)"),
    `surface=${dark.surface} cardBg=${dark.cardBg}`
  );
  await page.emulateMedia({ colorScheme: "light" });

  // 7. 新排版/圆角令牌转发为工具类
  const utilities = await page.evaluate(() => {
    const el = document.createElement("div");
    el.className = "text-display rounded-card shadow-lift";
    document.body.appendChild(el);
    const cs = getComputedStyle(el);
    const out = {
      fontSize: cs.fontSize,
      tracking: cs.letterSpacing,
      weight: cs.fontWeight,
      radius: cs.borderRadius,
      shadow: cs.boxShadow.slice(0, 200),
    };
    el.remove();
    return out;
  });
  check(
    "text-display 工具类生效（28px / -0.022em / 700）",
    utilities.fontSize === "28px" &&
      utilities.tracking.startsWith("-0.6") &&
      utilities.weight === "700",
    JSON.stringify(utilities)
  );
  check(
    "rounded-card=20px + shadow-lift 工具类生效",
    utilities.radius === "20px" && utilities.shadow.includes("48px"),
    `radius=${utilities.radius} shadow=${utilities.shadow}`
  );

  // 8. 深色玻璃收敛值（blur 16 / 深 rgba(28,28,30,.78)）
  const glassProbe = await page.evaluate(() => {
    const el = document.createElement("div");
    el.className = "glass";
    document.body.appendChild(el);
    const cs = getComputedStyle(el);
    const out = { bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter };
    el.remove();
    return out;
  });
  check(
    ".glass 收敛（浅色白 0.8 / blur 16px）",
    glassProbe.bg === "rgba(255, 255, 255, 0.8)" && glassProbe.blur.includes("16px"),
    JSON.stringify(glassProbe)
  );

  // 9. 全程无 pageerror
  check("全程无 pageerror", errors.length === 0, errors.join(" | ") || "0 errors");

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
