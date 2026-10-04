// 阶段 15 验证：护肤/我的（步骤 Stagger+序号 accent / 打卡勾选 PopIn /
// 产品网格 Stagger+Lift / PillGroup Pressable+实心 accent / chip 云交错 / ?tab= 回归）
// 铁律：只断言 DOM/computedStyle/HTTP 状态，绝不截图读图
// 数据：用户步骤/产品为空 → 脚本自建 1 产品+3 步骤，结束后删除（teardown 保证还原）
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

async function postJSON(path, body) {
  const r = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`POST ${path} → ${r.status}`);
  return r.json();
}
async function del(path) {
  await fetch(BASE + path, { method: "DELETE" }).catch(() => {});
}

(async () => {
  // ===== setup：临时测试数据 =====
  const { product } = await postJSON("/api/products", {
    name: "验证专用·温和洁面",
    category: "洁面",
    is_active: true,
  });
  const stepIds = [];
  for (const name of ["验证步骤一", "验证步骤二", "验证步骤三"]) {
    const { step } = await postJSON("/api/routine/steps", {
      routine_type: "morning",
      product_name: name,
      category: "洁面",
    });
    stepIds.push(step.id);
  }
  console.log(`（临时数据：product#${product.id}，steps ${stepIds.join("/")}，验证后删除）`);

  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));

    // ===== 1. 步骤列表：Stagger + 序号实心 accent + 打卡 PopIn =====
    await page.goto(BASE + "/routine?tab=morning", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    const steps = await page.evaluate(() => {
      const list = document.querySelector("main .space-y-3");
      if (!list) return { found: false };
      const items = Array.from(list.children);
      const firstCard = items[0];
      const badge = firstCard.querySelector("[class*='rounded-full']");
      const completeBtn = Array.from(document.querySelectorAll("main button")).find((b) =>
        b.textContent.includes("记录今日完成")
      );
      return {
        found: true,
        count: items.length,
        withStyle: items.filter((el) => (el.getAttribute("style") || "").length > 0).length,
        badgeBg: badge ? getComputedStyle(badge).backgroundColor : null,
        badgeImg: badge ? getComputedStyle(badge).backgroundImage : null,
        popIn: completeBtn
          ? !!Array.from(completeBtn.querySelectorAll("span")).find(
              (s) => (s.getAttribute("style") || "").length > 0
            )
          : null,
      };
    });
    check(
      "步骤前 3 项带 motion inline style（Stagger）",
      steps.found && steps.count >= 3 && steps.withStyle >= 3,
      JSON.stringify(steps)
    );
    check(
      "步骤序号实心 accent（无渐变）",
      steps.badgeBg === "rgb(124, 92, 252)" && steps.badgeImg === "none",
      `bg=${steps.badgeBg}`
    );
    check("打卡按钮勾选 PopIn（motion span）", steps.popIn === true, `popIn=${steps.popIn}`);

    // ===== 2. 产品库：网格 Stagger+Lift，数量与 API 一致 =====
    const apiCount = (await (await fetch(BASE + "/api/products")).json()).products.length;
    await page.goto(BASE + "/routine?tab=products", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    const grid = await page.evaluate(() => {
      const g = document.querySelector("main .grid.gap-4.sm\\:grid-cols-2");
      if (!g) return { found: false };
      const items = Array.from(g.children);
      return {
        found: true,
        count: items.length,
        withStyle: items.filter((el) => (el.getAttribute("style") || "").length > 0).length,
        hoverable: !!g.querySelector("[class*='hover:shadow-lift']"),
      };
    });
    check(
      "产品网格 Stagger（数量与 API 一致）",
      grid.found && grid.count === apiCount && grid.withStyle >= Math.min(grid.count, 1),
      `dom=${grid.count} api=${apiCount} withStyle=${grid.withStyle}`
    );
    check("产品卡 hoverable（Lift+shadow-lift）", grid.found && grid.hoverable === true);

    // ===== 3. AI 建议：PillGroup 实心 accent =====
    await page.goto(BASE + "/routine?tab=ai", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    const pills = await page.evaluate(() => {
      const actives = Array.from(document.querySelectorAll("main [aria-pressed='true']"));
      return {
        count: actives.length,
        bg: actives[0] ? getComputedStyle(actives[0]).backgroundColor : null,
        img: actives[0] ? getComputedStyle(actives[0]).backgroundImage : null,
      };
    });
    check(
      "PillGroup active 实心 accent（肤质/预算默认选中）",
      pills.count >= 2 && pills.bg === "rgb(124, 92, 252)" && pills.img === "none",
      JSON.stringify(pills)
    );

    // ===== 4. 我的：chip 云交错 =====
    await page.goto(BASE + "/profile", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    const chips = await page.evaluate(() => {
      const sections = Array.from(document.querySelectorAll("main section[aria-label]"));
      const chipWraps = sections.flatMap((s) =>
        Array.from(s.querySelectorAll(".flex.flex-wrap > div"))
      );
      return {
        sections: sections.length,
        chips: chipWraps.length,
        withStyle: chipWraps.filter((el) => (el.getAttribute("style") || "").length > 0).length,
      };
    });
    check(
      "chip 云 Stagger（前 3 项 inline style）",
      chips.sections >= 3 && chips.chips > 0 && chips.withStyle >= Math.min(chips.chips, 3),
      JSON.stringify(chips)
    );

    // ===== 5. ?tab= URL 受控回归 =====
    await page.goto(BASE + "/insights?tab=photos", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const tabReg = await page.evaluate(() => {
      const t = Array.from(document.querySelectorAll('[role="tab"]')).find(
        (x) => x.textContent.trim() === "照片"
      );
      return t ? t.getAttribute("aria-selected") : null;
    });
    check("?tab=photos 直达选中「照片」", tabReg === "true", `aria-selected=${tabReg}`);
    await page.goto(BASE + "/routine?tab=products", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const tabReg2 = await page.evaluate(() => {
      const t = Array.from(document.querySelectorAll('[role="tab"]')).find(
        (x) => x.textContent.trim() === "产品库"
      );
      return t ? t.getAttribute("aria-selected") : null;
    });
    check("?tab=products 直达选中「产品库」", tabReg2 === "true", `aria-selected=${tabReg2}`);

    // ===== 6. 4 页 200 + 无 pageerror =====
    for (const p of ["/", "/insights", "/routine", "/profile"]) {
      const resp = await fetch(BASE + p);
      check(`GET ${p} → 200`, resp.status === 200, `status=${resp.status}`);
    }
    check("全程无 pageerror", errors.length === 0, errors.join(" | ") || "0 errors");
  } finally {
    await browser.close();
    // ===== teardown：删除临时数据 =====
    for (const id of stepIds) await del(`/api/routine/steps/${id}`);
    await del(`/api/products/${product.id}`);
    const left = (await (await fetch(BASE + "/api/products")).json()).products.length;
    console.log(`（临时数据已删除，products 剩余 ${left}）`);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
