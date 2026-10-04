// 阶段 12 验证：导航重构（桌面 active 实心药丸 / 移动浮动胶囊底栏 / layoutId 滑动）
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

  // ===== 桌面端 =====
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1600);

  // 1. 桌面侧栏：active 药丸存在、实心 accent、在 active 链接内
  const desk = await page.evaluate(() => {
    const pill = document.querySelector('[data-nav-pill="desktop"]');
    const activeLink = document.querySelector('aside a[aria-current="page"]');
    return {
      pillExists: !!pill,
      bg: pill ? getComputedStyle(pill).backgroundColor : null,
      insideActive: pill && activeLink ? activeLink.contains(pill) : false,
      label: activeLink ? activeLink.textContent.trim() : null,
      sidebarBg: (() => {
        const a = document.querySelector("aside");
        return a ? getComputedStyle(a).backgroundColor : null;
      })(),
    };
  });
  check(
    "桌面 active 药丸：存在 / 实心 accent / 位于 active 链接内",
    desk.pillExists && desk.bg === "rgb(124, 92, 252)" && desk.insideActive && desk.label === "对话",
    JSON.stringify(desk)
  );
  check(
    "桌面侧栏去玻璃化（浅色白底）",
    desk.sidebarBg === "rgb(255, 255, 255)",
    `sidebarBg=${desk.sidebarBg}`
  );

  // 2. 导航到 /insights → 药丸滑动跟随（仍唯一、移入洞察链接、x 坐标变化）
  const beforeX = await page.evaluate(() => {
    const p = document.querySelector('[data-nav-pill="desktop"]');
    return p ? p.getBoundingClientRect().y : null;
  });
  await page.locator('aside a:has-text("洞察")').click();
  await page.waitForTimeout(1200);
  const afterNav = await page.evaluate(() => {
    const pills = document.querySelectorAll('[data-nav-pill="desktop"]');
    const activeLink = document.querySelector('aside a[aria-current="page"]');
    const p = pills[0];
    return {
      count: pills.length,
      y: p ? p.getBoundingClientRect().y : null,
      insideActive: p && activeLink ? activeLink.contains(p) : false,
      label: activeLink ? activeLink.textContent.trim() : null,
    };
  });
  check(
    "切换页面后药丸唯一且滑动跟随（洞察）",
    afterNav.count === 1 && afterNav.insideActive && afterNav.label === "洞察" && afterNav.y !== beforeX,
    JSON.stringify({ beforeX, ...afterNav })
  );

  // ===== 移动端 =====
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  mob.on("pageerror", (e) => errors.push("mob:" + String(e).slice(0, 80)));
  await mob.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await mob.waitForTimeout(1600);

  // 3. 移动底栏：浮动胶囊（圆角 ≥28px、bottom > 0、glass 半透明）
  const bar = await mob.evaluate(() => {
    const nav = document.querySelector("nav.glass"); // 移动底栏（桌面 nav 在 aside 内、无 glass）
    if (!nav) return null;
    const cs = getComputedStyle(nav);
    const r = nav.getBoundingClientRect();
    return {
      radius: parseFloat(cs.borderTopLeftRadius),
      bottomGap: window.innerHeight - r.bottom,
      bg: cs.backgroundColor,
      blur: cs.backdropFilter || cs.webkitBackdropFilter,
      shadow: cs.boxShadow.includes("40px"),
    };
  });
  check(
    "移动底栏浮动胶囊（圆角≥28 / 底部悬空 / glass 模糊）",
    !!bar && bar.radius >= 28 && bar.bottomGap > 8 && bar.blur.includes("blur") && bar.shadow,
    JSON.stringify(bar)
  );

  // 4. 移动 active 药丸存在且跟随
  const mobPill = await mob.evaluate(() => {
    const pill = document.querySelector('[data-nav-pill="mobile"]');
    const activeLink = document.querySelector('nav.glass a[aria-current="page"]');
    return {
      exists: !!pill,
      insideActive: pill && activeLink ? activeLink.contains(pill) : false,
      label: activeLink ? activeLink.textContent.trim() : null,
      bg: pill ? getComputedStyle(pill).backgroundColor : null,
    };
  });
  check(
    "移动 active 药丸在「洞察」链接内",
    mobPill.exists && mobPill.insideActive && mobPill.label === "洞察",
    JSON.stringify(mobPill)
  );
  await mob.locator('nav.glass a:has-text("护肤")').click();
  await mob.waitForTimeout(1200);
  const mobAfter = await mob.evaluate(() => {
    const pills = document.querySelectorAll('[data-nav-pill="mobile"]');
    const activeLink = document.querySelector('nav.glass a[aria-current="page"]');
    return {
      count: pills.length,
      insideActive: pills[0] && activeLink ? activeLink.contains(pills[0]) : false,
      label: activeLink ? activeLink.textContent.trim() : null,
    };
  });
  check(
    "移动切换后药丸唯一且跟随（护肤）",
    mobAfter.count === 1 && mobAfter.insideActive && mobAfter.label === "护肤",
    JSON.stringify(mobAfter)
  );

  // 5. 四页 HTTP 200 + 无 pageerror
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
