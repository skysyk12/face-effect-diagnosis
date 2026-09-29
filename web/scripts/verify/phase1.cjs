// 阶段 1 验证：令牌存在 / 暗色切换 / 字体 / 路由 200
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
  const page = await browser.newPage();

  // 1. 六个路由 200
  for (const route of ["/", "/timeline", "/insights", "/products", "/routine", "/profile"]) {
    const res = await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    check(`路由 ${route} → 200`, res && res.status() === 200, `status=${res && res.status()}`);
  }

  // 2. 新令牌存在（浅色）
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  const light = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      accent: cs.getPropertyValue("--accent").trim(),
      glassBg: cs.getPropertyValue("--glass-bg").trim(),
      bg: cs.getPropertyValue("--bg").trim(),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      fontFamily: getComputedStyle(document.body).fontFamily,
    };
  });
  check("令牌 --accent 存在", light.accent === "#7c5cfc", light.accent);
  check("令牌 --glass-bg 存在", light.glassBg.includes("0.62"), light.glassBg);
  check("body 背景色 = --bg", light.bodyBg === "rgb(246, 246, 250)", light.bodyBg);

  // 3. 字体含 Inter / Noto
  check(
    "字体栈含 Inter + Noto",
    light.fontFamily.includes("Inter") && /Noto/i.test(light.fontFamily),
    light.fontFamily.slice(0, 80)
  );

  // 4. 暗色模式切换
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload({ waitUntil: "domcontentloaded" });
  const dark = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg: cs.getPropertyValue("--bg").trim(),
      accent: cs.getPropertyValue("--accent").trim(),
      bodyBg: getComputedStyle(document.body).backgroundColor,
    };
  });
  check("暗色 --bg 生效", dark.bg === "#0c0d13", dark.bg);
  check("暗色 body 背景变化", dark.bodyBg === "rgb(12, 13, 19)", dark.bodyBg);
  check("暗色 --accent 提亮", dark.accent === "#a78bfa", dark.accent);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
