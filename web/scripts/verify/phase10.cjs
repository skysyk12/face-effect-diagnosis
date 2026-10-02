// 阶段 10 验证：motion 地基（template 页面过渡 / 高度链 / ?tab= 不重挂载 / reduced-motion）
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

  // 1. 四页 HTTP 200
  for (const p of ["/", "/insights", "/routine", "/profile"]) {
    const resp = await fetch(BASE + p);
    check(`GET ${p} → 200`, resp.status === 200, `status=${resp.status}`);
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));

  // 2. template 存在且入场后 settle（computed opacity 1、无位移）
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);
  const tpl = await page.evaluate(() => {
    const el = document.querySelector("main.app-page > div");
    if (!el) return { exists: false };
    const cs = getComputedStyle(el);
    return { exists: true, opacity: cs.opacity, transform: cs.transform, display: cs.display };
  });
  check(
    "template motion.div 存在且 settle（opacity=1 / transform=none / flex）",
    tpl.exists && tpl.opacity === "1" && (tpl.transform === "none" || tpl.transform === "matrix(1, 0, 0, 1, 0, 0)") && tpl.display === "flex",
    JSON.stringify(tpl)
  );

  // 3. chat 高度链未断：Composer textarea 贴近视口底部且在视口内
  const composer = await page.evaluate(() => {
    const ta = document.querySelector("main textarea");
    if (!ta) return { exists: false };
    const r = ta.getBoundingClientRect();
    return { exists: true, bottom: r.bottom, vh: window.innerHeight, visible: r.height > 0 };
  });
  check(
    "chat Composer 在视口内贴底（高度链完好）",
    composer.exists && composer.visible && composer.bottom > composer.vh - 200 && composer.bottom <= composer.vh + 1,
    JSON.stringify(composer)
  );

  // 4. 客户端导航 → template 重挂载（元素身份变化）
  await page.evaluate(() => {
    window.__tpl = document.querySelector("main.app-page > div");
  });
  await page.locator('nav a:has-text("洞察"), aside a:has-text("洞察")').first().click();
  await page.waitForTimeout(1600);
  const remounted = await page.evaluate(() => {
    const now = document.querySelector("main.app-page > div");
    return now && now !== window.__tpl;
  });
  check("pathname 变化 → template 重挂载", remounted === true);

  // 5. ?tab= 变化 → template 不重挂载（元素身份不变）
  await page.evaluate(() => {
    window.__tpl2 = document.querySelector("main.app-page > div");
  });
  await page.locator('button:has-text("相关性")').first().click();
  await page.waitForTimeout(900);
  const notRemounted = await page.evaluate(() => {
    const now = document.querySelector("main.app-page > div");
    const urlTab = new URL(location.href).searchParams.get("tab");
    return { same: now === window.__tpl2, urlTab };
  });
  check(
    "?tab= 切换不重挂载 template（URL 受控回归）",
    notRemounted.same === true && notRemounted.urlTab === "correlations",
    JSON.stringify(notRemounted)
  );

  // 6. reduced-motion：motion 的 "user" 策略跳过 transform 动画（保留 opacity）。
  //    动画中途（~450ms）采样：reduce 下 transform 应为 none，非 reduce 下应仍在位移。
  const page2 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page2.on("pageerror", (e) => errors.push("rm:" + String(e).slice(0, 80)));
  await page2.emulateMedia({ reducedMotion: "reduce" });
  await page2.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page2.waitForTimeout(450);
  const rm = await page2.evaluate(() => {
    const el = document.querySelector("main.app-page > div");
    if (!el) return { exists: false };
    const s = el.getAttribute("style") || "";
    return { exists: true, transformNone: s.includes("transform: none"), style: s.slice(0, 90) };
  });
  check(
    "reduced-motion 下 transform 动画被跳过（中途即 none）",
    rm.exists && rm.transformNone === true,
    JSON.stringify(rm)
  );
  await page2.close();

  // 6b. 对照：非 reduce 中途 transform 仍在动画（证明 6 有区分度）
  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(450);
  const early = await page.evaluate(() => {
    const el = document.querySelector("main.app-page > div");
    return el ? el.getAttribute("style") || "" : "";
  });
  check(
    "对照：非 reduce 中途 transform 仍在动画（区分度）",
    early !== "" && !early.includes("transform: none"),
    `style=${early.slice(0, 90)}`
  );

  // 7. 全程无 pageerror
  check("全程无 pageerror", errors.length === 0, errors.join(" | ") || "0 errors");

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
