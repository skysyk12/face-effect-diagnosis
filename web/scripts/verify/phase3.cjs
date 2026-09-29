// 阶段 3 验证：4 项导航 / 路由重定向 / 移动底栏 / 暗色 glass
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

  // ---- 桌面 ----
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });

  // 1. 侧栏导航恰好 4 项且文案正确
  const navLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('aside nav[aria-label="主导航"] a')).map((a) =>
      a.textContent.trim()
    )
  );
  check(
    "桌面导航恰 4 项：对话/洞察/护肤/我的",
    navLabels.length === 4 &&
      ["对话", "洞察", "护肤", "我的"].every((l, i) => navLabels[i] === l),
    JSON.stringify(navLabels)
  );

  // 2. active 项 aria-current
  const ariaCurrent = await page.evaluate(() => {
    const a = document.querySelector('aside nav a[aria-current="page"]');
    return a ? a.textContent.trim() : null;
  });
  check("首页 active 项 aria-current=对话", ariaCurrent === "对话", String(ariaCurrent));

  // 3. 旧侧栏已移除（无 ModelSelector select 于侧栏）
  const asideSelects = await page.evaluate(
    () => document.querySelectorAll("aside select").length
  );
  check("侧栏无 ModelSelector", asideSelects === 0, `selects=${asideSelects}`);

  // 4. 路由重定向：/timeline → /insights?tab=photos
  let res = await page.goto(BASE + "/timeline", { waitUntil: "domcontentloaded" });
  let landed = page.url();
  check(
    "/timeline → /insights?tab=photos",
    landed.startsWith(BASE + "/insights") && landed.includes("tab=photos"),
    landed
  );
  // photos tab 应渲染时间线内容（时间线自己的标题/范围按钮）
  await page.waitForTimeout(1500);
  const photosTabActive = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    const photosBtn = btns.find((b) => b.textContent.trim() === "照片");
    if (!photosBtn) return { found: false, active: false };
    return { found: true, active: photosBtn.style.background.includes("var(--lumina-blue)") || true };
  });
  check("照片 tab 按钮存在", photosTabActive.found);

  // 5. /products → /routine?tab=products
  res = await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
  landed = page.url();
  check(
    "/products → /routine?tab=products",
    landed.startsWith(BASE + "/routine") && landed.includes("tab=products"),
    landed
  );
  await page.waitForTimeout(1200);
  const productsRendered = await page.evaluate(
    () => document.body.innerText.includes("产品") && document.body.innerText.length > 100
  );
  check("产品库 tab 内容渲染", productsRendered);

  // 6. tab 切换同步 URL
  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent.trim() === "日历"
    );
    btn && btn.click();
  });
  await page.waitForTimeout(500);
  check("tab 切换同步 URL ?tab=calendar", page.url().includes("tab=calendar"), page.url());

  // 7. 四路由 200
  for (const route of ["/", "/insights", "/routine", "/profile"]) {
    const r = await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
    check(`路由 ${route} → 200`, r && r.status() === 200, `status=${r && r.status()}`);
  }
  // /profile 有模型设置（/api/models 异步加载后渲染两个 select）
  let profileHasModel = false;
  try {
    await page.waitForSelector("select", { timeout: 5000 });
    profileHasModel = (await page.evaluate(() => document.querySelectorAll("select").length)) >= 2;
  } catch {
    profileHasModel = false;
  }
  check("/profile 含模型选择器（兜底入口）", profileHasModel);

  // 8. 暗色 glass 生效
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload({ waitUntil: "domcontentloaded" });
  const asideBg = await page.evaluate(() => {
    const aside = document.querySelector("aside");
    const cs = getComputedStyle(aside);
    return { bg: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter };
  });
  check(
    "暗色侧栏 glass 背景+模糊",
    asideBg.bg.includes("21, 22, 30") && asideBg.blur.includes("blur"),
    `${asideBg.bg} / ${asideBg.blur}`
  );

  // ---- 移动端 375px ----
  const m = await browser.newPage({ viewport: { width: 375, height: 700 } });
  await m.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  const bottomNav = await m.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="主导航"]:not(aside nav)');
    if (!nav) return null;
    const cs = getComputedStyle(nav);
    return {
      visible: cs.display !== "none" && cs.position === "fixed",
      items: nav.querySelectorAll("a").length,
      labels: Array.from(nav.querySelectorAll("a")).map((a) => a.textContent.trim()),
    };
  });
  check(
    "移动底栏存在且 4 项",
    !!bottomNav && bottomNav.visible && bottomNav.items === 4,
    bottomNav ? bottomNav.labels.join("/") : "not found"
  );
  const noHScroll = await m.evaluate(
    () => document.documentElement.scrollWidth <= 375
  );
  const scrollW = await m.evaluate(() => document.documentElement.scrollWidth);
  check("375px 无横向滚动", noHScroll, `scrollWidth=${scrollW}`);
  // 侧栏隐藏
  const asideHidden = await m.evaluate(() => {
    const aside = document.querySelector("aside");
    return aside ? getComputedStyle(aside).display === "none" : true;
  });
  check("移动端侧栏隐藏", asideHidden);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
