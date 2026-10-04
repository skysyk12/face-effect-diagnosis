// 阶段 13 验证：对话页（空态大字问候 / 快捷白卡 / 消息交错 motion /
// user 气泡实心 accent / 胶囊输入条 / 发送钮弹簧 / ModelMenu 进出场）
// 铁律：只断言 DOM/computedStyle/HTTP 状态，绝不截图读图；不发真实消息（不调外部 LLM）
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
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1800);

  // ===== 1. 空态：点「新对话」→ 大字问候 + 4 张快捷卡 =====
  await page.locator('button:has-text("新对话")').first().click();
  await page.waitForTimeout(1200);
  const hero = await page.evaluate(() => {
    const h1 = document.querySelector("main h1");
    const hello = Array.from(document.querySelectorAll("main p")).find((p) =>
      p.textContent.includes("你好，我是 Lumina")
    );
    const grid = document.getElementsByClassName("sm:grid-cols-2")[0];
    return {
      h1Text: h1 ? h1.textContent.trim() : null,
      h1Size: h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0,
      h1Weight: h1 ? getComputedStyle(h1).fontWeight : null,
      helloExists: !!hello,
      cards: grid ? grid.children.length : 0,
      cardBg: grid
        ? getComputedStyle(grid.querySelector("[class*='rounded-card']")).backgroundColor
        : null,
    };
  });
  check(
    "空态大字问候 h1（今天皮肤怎么样？，≥30px/700）",
    hero.h1Text === "今天皮肤怎么样？" && hero.h1Size >= 30 && hero.h1Weight === "700",
    JSON.stringify(hero)
  );
  check("空态 hello 行存在", hero.helloExists === true);
  check(
    "空态 4 张快捷白卡（浅色白底）",
    hero.cards === 4 && hero.cardBg === "rgb(255, 255, 255)",
    `cards=${hero.cards} bg=${hero.cardBg}`
  );

  // ===== 2. SessionList「新对话」按钮实心 accent =====
  const newBtn = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll("button")).find((x) =>
      x.textContent.includes("新对话")
    );
    if (!b) return null;
    const cs = getComputedStyle(b);
    return { bg: cs.backgroundColor, img: cs.backgroundImage };
  });
  check(
    "新对话按钮实心 accent（无渐变）",
    !!newBtn && newBtn.bg === "rgb(124, 92, 252)" && newBtn.img === "none",
    JSON.stringify(newBtn)
  );

  // ===== 3. 胶囊输入条 + 发送钮 =====
  const composer = await page.evaluate(() => {
    const ta = document.querySelector("main textarea");
    const bar = ta ? ta.closest("[class*='rounded-full']") : null;
    const send = document.querySelector("[title='发送']");
    return {
      barRadius: bar ? parseFloat(getComputedStyle(bar).borderTopLeftRadius) : 0,
      sendBg: send ? getComputedStyle(send).backgroundColor : null,
      sendImg: send ? getComputedStyle(send).backgroundImage : null,
      sendRadius: send ? parseFloat(getComputedStyle(send).borderTopLeftRadius) : 0,
    };
  });
  check(
    "输入条为胶囊（rounded-full ≥ 30px）",
    composer.barRadius >= 30,
    `radius=${composer.barRadius}`
  );
  check(
    "发送钮实心 accent 圆形（无渐变）",
    composer.sendBg === "rgb(124, 92, 252)" &&
      composer.sendImg === "none" &&
      composer.sendRadius >= 20,
    JSON.stringify(composer)
  );

  // ===== 4. ModelMenu 弹簧进出场 =====
  await page.locator('button[aria-label="模型选择"]').click();
  await page.waitForTimeout(600);
  const menuOpen = await page.evaluate(() => {
    const dd = document.querySelector("[class*='origin-top-right']");
    if (!dd) return { found: false };
    const r = dd.getBoundingClientRect();
    const cs = getComputedStyle(dd);
    return {
      found: true,
      h: Math.round(r.height),
      bg: cs.backgroundColor,
      style: (dd.getAttribute("style") || "").slice(0, 60),
    };
  });
  check(
    "ModelMenu 下拉打开（白卡 + motion inline style）",
    menuOpen.found && menuOpen.h > 100 && menuOpen.bg === "rgb(255, 255, 255)" && !!menuOpen.style,
    JSON.stringify(menuOpen)
  );
  await page.locator("div.fixed.inset-0.z-40").click();
  await page.waitForTimeout(500);
  const menuGone = await page.evaluate(
    () => !document.querySelector("[class*='origin-top-right']")
  );
  check("ModelMenu 点击外部后退出（含退场动画）", menuGone === true);

  // ===== 5. 切到有内容的会话：消息项 motion inline style + user 气泡 =====
  // 此时列表已刷新（新空会话置顶），所以在这里现取目标行坐标：
  // 第一条标题不是「新对话」的行（空壳的标题都是「新对话」）
  const target = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("新对话")
    );
    const col = btn ? btn.closest("div.flex.h-full.flex-col") : null;
    if (!col) return null;
    for (const row of Array.from(col.querySelectorAll(".group"))) {
      const title = row.querySelector(".truncate")?.textContent.trim();
      if (title && title !== "新对话") {
        const r = row.getBoundingClientRect();
        return { title, x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      }
    }
    return null;
  });
  if (target) {
    await page.mouse.click(target.x, target.y);
    await page.waitForTimeout(1800);
    const msgs = await page.evaluate(() => {
      const wrap = document.querySelector("[class*='space-y-5']");
      const motionItems = wrap
        ? Array.from(wrap.children).filter((el) => (el.getAttribute("style") || "").length > 0)
        : [];
      const bubble = document.querySelector("[class*='rounded-[1.375rem]']");
      const heroGone = !document.querySelector("main h1");
      return {
        total: wrap ? wrap.children.length : 0,
        motion: motionItems.length,
        bubbleBg: bubble ? getComputedStyle(bubble).backgroundColor : null,
        bubbleImg: bubble ? getComputedStyle(bubble).backgroundImage : null,
        heroGone,
      };
    });
    check(
      "切回会话后空态消失",
      msgs.heroGone === true,
      `heroGone=${msgs.heroGone}`
    );
    check(
      "消息项带 motion inline style（交错入场）",
      msgs.total > 0 && msgs.motion >= Math.min(msgs.total, 1),
      `total=${msgs.total} motion=${msgs.motion}`
    );
    check(
      "user 气泡实心 accent（rgb(124,92,252)，无渐变）",
      msgs.bubbleBg === "rgb(124, 92, 252)" && msgs.bubbleImg === "none",
      `bg=${msgs.bubbleBg} img=${msgs.bubbleImg}`
    );
  } else {
    check("存在有内容的历史会话可用于消息区验证", false, "会话列表全是空壳");
  }

  // ===== 6. 四页 HTTP 200 + 无 pageerror =====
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
