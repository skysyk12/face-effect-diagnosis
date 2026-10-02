// 阶段 11 验证：原语层 Apple 化（Tabs 滑块 / Dialog 退出动画 / Button 弹簧 /
// 大字标题 / Card 明暗描边 / primary 实心 accent）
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
  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);

  // 2. PageHeader 大字标题（text-display = 28px / 700）
  const h1 = await page.evaluate(() => {
    const el = document.querySelector("main h1");
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { size: cs.fontSize, weight: cs.fontWeight };
  });
  check(
    "PageHeader 大字标题（28px/700）",
    !!h1 && h1.size === "28px" && h1.weight === "700",
    JSON.stringify(h1)
  );

  // 3. Tabs 滑块：每个 tablist 恰好 1 个；切 tab 后跟随新 active 项
  const slider1 = await page.evaluate(() => {
    const lists = Array.from(document.querySelectorAll('[role="tablist"]'));
    return {
      tablists: lists.length,
      perList: lists.map((l) => l.querySelectorAll("[data-tab-slider]").length),
    };
  });
  check(
    "每个 Tabs 实例滑块唯一（洞察页 2 个实例）",
    slider1.tablists === 2 && slider1.perList.every((n) => n === 1),
    JSON.stringify(slider1)
  );

  const before = await page.evaluate(() => {
    const list = Array.from(document.querySelectorAll('[role="tablist"]'))
      .find((l) => l.textContent.includes("相关性"));
    const s = list && list.querySelector("[data-tab-slider]");
    return s ? s.getBoundingClientRect().x : null;
  });
  await page.locator('[role="tab"]:has-text("相关性")').first().click();
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => {
    const list = Array.from(document.querySelectorAll('[role="tablist"]'))
      .find((l) => l.textContent.includes("相关性"));
    if (!list) return { found: false };
    const s = list.querySelector("[data-tab-slider]");
    const active = list.querySelector('[role="tab"][aria-selected="true"]');
    return {
      found: true,
      count: list.querySelectorAll("[data-tab-slider]").length,
      x: s ? s.getBoundingClientRect().x : null,
      insideActive: s && active ? active.contains(s) : false,
      tab: active ? active.textContent : null,
    };
  });
  check(
    "切 tab 后滑块仍唯一且移入新 active 项",
    after.found && after.count === 1 && after.insideActive && after.tab === "相关性" && after.x !== before,
    JSON.stringify({ before, ...after })
  );

  // 4. Card 描边语义：浅色 transparent，深色 hairline
  const cardLight = await page.evaluate(() => {
    const card = document.querySelector("main .shadow-card");
    return card ? getComputedStyle(card).borderTopColor : null;
  });
  check("浅色 Card 无边框（transparent）", cardLight === "rgba(0, 0, 0, 0)", cardLight);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(400);
  const cardDark = await page.evaluate(() => {
    const card = document.querySelector("main .shadow-card");
    return card ? getComputedStyle(card).borderTopColor : null;
  });
  check("深色 Card hairline 描边", cardDark === "rgba(255, 255, 255, 0.1)", cardDark);
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(300);

  // 5. primary Button 实心 accent（无渐变）+ 按压弹簧（mousedown 时 scale）
  await page.goto(BASE + "/routine?tab=products", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);
  const addBtn = page.locator('main button:has-text("添加产品")').first();
  const btnBg = await addBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { bg: cs.backgroundColor, img: cs.backgroundImage };
  });
  check(
    "primary Button 实心 accent（rgb(124,92,252)，无渐变）",
    btnBg.bg === "rgb(124, 92, 252)" && btnBg.img === "none",
    JSON.stringify(btnBg)
  );
  await addBtn.hover();
  await page.mouse.down();
  await page.waitForTimeout(120);
  const pressed = await addBtn.evaluate((el) => el.getAttribute("style") || "");
  check(
    "Button 按压弹簧（mousedown 时 inline scale）",
    /scale\(0\.9[0-9]/.test(pressed),
    `style=${pressed.slice(0, 60)}`
  );
  await page.mouse.up(); // down+up = 完整点击，Dialog 应已打开
  await page.waitForTimeout(600);
  const dlgOpen = await page.evaluate(() => !!document.querySelector("dialog[open]"));
  check("产品 Dialog 打开", dlgOpen === true);

  await page.locator('dialog button:has-text("取消")').first().click();
  await page.waitForTimeout(50); // 退出动画进行中
  const closingState = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return { stillOpen: !!d, closing: d ? d.classList.contains("ui-dialog--closing") : false };
  });
  check(
    "取消后立刻：dialog 仍 open 且处于 closing（退出动画生效）",
    closingState.stillOpen && closingState.closing,
    JSON.stringify(closingState)
  );
  await page.waitForTimeout(600);
  const dlgGone = await page.evaluate(() => !!document.querySelector("dialog[open]"));
  check("600ms 后 dialog 已关闭", dlgGone === false);

  // 7. Esc 同样走退出动画流（onCancel preventDefault）
  await addBtn.click();
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(50);
  const escClosing = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return { stillOpen: !!d, closing: d ? d.classList.contains("ui-dialog--closing") : false };
  });
  check(
    "Esc 后立刻：dialog 仍 open 且 closing（Esc 走退出动画流）",
    escClosing.stillOpen && escClosing.closing,
    JSON.stringify(escClosing)
  );
  await page.waitForTimeout(600);
  const escGone = await page.evaluate(() => !!document.querySelector("dialog[open]"));
  check("Esc 600ms 后 dialog 已关闭", escGone === false);

  // 8. 全程无 pageerror
  check("全程无 pageerror", errors.length === 0, errors.join(" | ") || "0 errors");

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
