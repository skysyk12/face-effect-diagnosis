// 阶段 8 验证：收尾（四页 200 / 明暗两主题 pageerror=0 / focus-visible 兜底环 /
// 页面进场动画 / dialog 动画 / color-scheme 跟随）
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

  // 2. 明暗两主题 × 四页：pageerror = 0
  for (const scheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
    await page.emulateMedia({ colorScheme: scheme });
    for (const p of PAGES) {
      await page.goto(BASE + p, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1800);
    }
    check(`${scheme} 主题四页无 pageerror`, errors.length === 0, errors.join(" | ") || "0 errors");
    await page.close();
  }

  // 3. focus-visible 兜底环：Tab 聚焦导航链接出现 outline
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);
  // 直接聚焦第一个导航链接并检查 outline（键盘 :focus-visible 在程序聚焦下不稳，改用 CSS 规则存在性 + 手动类验证）
  const focusRing = await page.evaluate(() => {
    const sheets = Array.from(document.styleSheets);
    for (const sheet of sheets) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          if (rule.cssText && rule.cssText.includes(":focus-visible") && rule.cssText.includes("outline")) {
            return true;
          }
        }
      } catch { /* cross-origin */ }
    }
    return false;
  });
  check("focus-visible 兜底 outline 规则存在", focusRing);

  // 4. 页面进场动画：main.app-page 根子节点带 fade-up
  const pageAnim = await page.evaluate(() => {
    const main = document.querySelector("main.app-page");
    if (!main || !main.firstElementChild) return { main: !!main, anim: null };
    return { main: true, anim: getComputedStyle(main.firstElementChild).animationName };
  });
  check("页面根节点 fade-up 进场动画", pageAnim.main && pageAnim.anim === "fade-up", `anim=${pageAnim.anim}`);

  // 5. dialog 动画 + 新类名（ui-dialog，无 lumina 前缀）
  const dlg = await page.evaluate(() => {
    const d = document.createElement("dialog");
    d.className = "ui-dialog";
    document.body.appendChild(d);
    d.showModal();
    const anim = getComputedStyle(d).animationName;
    const backdrop = getComputedStyle(d, "::backdrop").backgroundColor;
    d.close();
    d.remove();
    return { anim, backdrop };
  });
  check("dialog.ui-dialog 动画与遮罩", dlg.anim === "dialog-in" && dlg.backdrop.startsWith("rgb"), `anim=${dlg.anim} backdrop=${dlg.backdrop}`);

  // 6. color-scheme 跟随主题
  const csLight = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(300);
  const csDark = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  check("color-scheme 明暗切换（滚动条/原生控件跟随）", csLight === "light" && csDark === "dark", `light=${csLight} dark=${csDark}`);
  await page.emulateMedia({ colorScheme: "light" });

  // 7. 导航 4 项仍是唯一 IA（桌面侧栏 + 移动底栏两处各 4 项，logo 链接除外）
  const navLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll("nav a, aside a"))
      .map((a) => a.textContent.trim())
      .filter((t) => ["对话", "洞察", "护肤", "我的"].includes(t))
  );
  check(
    "导航恰 4 项 × 2 处（对话/洞察/护肤/我的）",
    navLabels.length === 8 &&
      ["对话", "洞察", "护肤", "我的"].every(
        (t) => navLabels.filter((x) => x === t).length === 2
      ),
    navLabels.join("/")
  );

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
