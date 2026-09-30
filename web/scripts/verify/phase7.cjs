// 阶段 7 验证：我的页（8 类 chip 区 / --cat-* 色板解析 / 模型设置 / 关于 / 暗色可读）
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + "/profile", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);

  // 1. 页面标题「我的」
  const h1 = await page.evaluate(() => document.querySelector("h1")?.textContent?.trim());
  check("页面标题为「我的」", h1 === "我的", String(h1));

  // 2. 8 类 chip 区渲染（有数据或「暂无记录」均算）
  const sections = await page.evaluate(() =>
    Array.from(document.querySelectorAll("section[aria-label]")).map((s) =>
      s.getAttribute("aria-label")
    )
  );
  const expected = ["待跟进", "症状", "触发因素", "风险备注", "目标", "偏好", "护肤流程", "在用产品"];
  check(
    "8 类 chip 区渲染",
    expected.every((t) => sections.includes(t)),
    sections.join("/")
  );

  // 3. chip（若有）--cat-* 色板解析：color 与 color-mix 背景都应是 rgb/rgba
  const chipStyle = await page.evaluate(() => {
    const chip = document.querySelector("section[aria-label] span");
    if (!chip) return null;
    const cs = getComputedStyle(chip);
    return { color: cs.color, bg: cs.backgroundColor };
  });
  // Chrome 对 color-mix 的计算值序列化为 color(srgb …) 而非 rgba()，两种都算解析成功
  const resolved = (v) => v && (v.startsWith("rgb") || v.startsWith("color("));
  check(
    "chip 色板解析（或全部暂无记录）",
    chipStyle === null || (resolved(chipStyle.color) && resolved(chipStyle.bg)),
    chipStyle ? `color=${chipStyle.color} bg=${chipStyle.bg}` : "无 chip（档案空）"
  );

  // 4. 模型设置兜底入口（两个 select 异步加载）
  const modelSelects = await page
    .waitForSelector("select", { timeout: 6000 })
    .then(() => page.evaluate(() => document.querySelectorAll("select").length))
    .catch(() => 0);
  check("模型设置入口含 2 个 select", modelSelects >= 2, `selects=${modelSelects}`);

  // 5. 关于区块
  const about = await page.evaluate(() => {
    const t = document.body.innerText;
    return t.includes("关于") && t.includes("Lumina") && t.includes("dermaguard.db");
  });
  check("关于区块渲染（应用名+数据说明）", about);

  // 6. 暗色模式：页面底色切换 + chip（若有）仍解析
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(400);
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check("暗色模式 body 底色切换", lightBg !== darkBg, `light=${lightBg} dark=${darkBg}`);
  const darkChip = await page.evaluate(() => {
    const chip = document.querySelector("section[aria-label] span");
    if (!chip) return null;
    const cs = getComputedStyle(chip);
    return { color: cs.color, bg: cs.backgroundColor };
  });
  check(
    "暗色下 chip 仍正确解析（或无 chip）",
    darkChip === null ||
      (resolved(darkChip.color) && resolved(darkChip.bg) &&
        (!chipStyle || darkChip.color !== chipStyle.color)),
    darkChip ? `color=${darkChip.color} bg=${darkChip.bg}` : "无 chip"
  );
  await page.emulateMedia({ colorScheme: "light" });

  // 7. 移动端 375px 无横向滚动
  const m = await browser.newPage({ viewport: { width: 375, height: 700 } });
  await m.goto(BASE + "/profile", { waitUntil: "domcontentloaded" });
  await m.waitForTimeout(2000);
  const noHScrollM = await m.evaluate(() => document.documentElement.scrollWidth <= 375);
  check("375px 我的页无横向滚动", noHScrollM);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
