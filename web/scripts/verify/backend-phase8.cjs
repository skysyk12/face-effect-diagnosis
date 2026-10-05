// 后端 Phase 8 验证：SSE 流式 UI + 富卡片持久化渲染 + 会话自动标题 + 照片 lightbox
// 前置：会话 9（标题"泛红痘痘护肤记录"）历史中含 routine_completion / log / photo_analysis 卡片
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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));

  // ===== 1. 富卡片持久化渲染（会话 9 历史） =====
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);

  // 会话列表里点"泛红痘痘护肤记录"（坐标点击，避免重名/重排坑）
  const clicked = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".w-56 .group"));
    for (const row of rows) {
      const t = row.querySelector(".truncate");
      if (t && t.textContent.includes("泛红痘痘护肤记录")) {
        const r = row.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }
    }
    return null;
  });
  if (clicked) {
    await page.mouse.click(clicked.x, clicked.y);
    await page.waitForTimeout(2500);
  }
  check("找到并打开会话「泛红痘痘护肤记录」", !!clicked);

  const bodyText1 = await page.evaluate(() => document.querySelector("main")?.innerText ?? "");
  check(
    "RoutineCheckinCard 持久化渲染（连续打卡）",
    /打卡成功|已打过卡/.test(bodyText1) && bodyText1.includes("连续打卡"),
    bodyText1.match(/连续打卡 \d+ 天/)?.[0] ?? "未找到"
  );
  check(
    "LogResultCard 持久化渲染（已记录/已更新）",
    /已记录|已更新/.test(bodyText1),
    bodyText1.match(/已记录|已更新/)?.[0] ?? "未找到"
  );
  check(
    "PhotoAnalysisCard 持久化渲染（照片分析 + 指标 chip）",
    bodyText1.includes("照片分析") && /泛红 \d+\/10/.test(bodyText1) && /痘痘 \d+ 颗/.test(bodyText1),
    bodyText1.match(/照片分析.{0,20}/)?.[0] ?? "未找到"
  );

  // ===== 2. 照片 lightbox（点 PhotoAnalysisCard 缩略图） =====
  const thumbLoc = page.locator('main img.cursor-zoom-in[src*="id=11"]').first();
  let lightboxOn = false;
  try {
    await thumbLoc.scrollIntoViewIfNeeded({ timeout: 3000 });
    await thumbLoc.click({ timeout: 3000 });
    await page.waitForSelector(".fixed.inset-0.z-50 img", { timeout: 3000 });
    lightboxOn = true;
  } catch {
    /* lightboxOn stays false */
  }
  check("照片 lightbox 打开", lightboxOn);
  if (lightboxOn) {
    // 点遮罩左上角（图片通常铺不满角落；合成 dispatchEvent 不触发 React onClick，用语义点击）
    await page
      .locator(".fixed.inset-0.z-50")
      .first()
      .click({ position: { x: 8, y: 8 }, timeout: 3000 })
      .catch(() => {});
    await page.waitForTimeout(700);
    const lightboxOff = await page.evaluate(
      () => !document.querySelector(".fixed.inset-0.z-50 img")
    );
    check("照片 lightbox 点击关闭", lightboxOff);
  } else {
    check("照片 lightbox 点击关闭", false, "lightbox 未打开");
  }

  // ===== 3. 流式 UI：live 工具活动行/逐字光标在 done 前出现 =====
  // 新对话 → 发一条必然触发 save_log 的消息
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    const btn = btns.find((b) => b.textContent.trim() === "新对话");
    if (btn) btn.click();
  });
  await page.waitForTimeout(1200);
  await page.fill("main textarea", "今天睡眠7.5小时，帮我记一下");
  await page.press("main textarea", "Enter");

  // 轮询：done 前抓到 live 状态（工具活动行或流式光标）；
  // done 判定 = textarea 重新可用（sending=false，模型行为无关，消除 LLM 随机性）
  let liveSeen = "";
  let turnDone = false;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => {
      const main = document.querySelector("main");
      const cursor = !!main?.querySelector(".md-body .animate-pulse");
      const liveRows = !!main?.querySelector(".rounded-2xl.bg-surface-2 .text-ink-2");
      const ta = main?.querySelector("textarea");
      return { cursor, liveRows, enabled: ta ? !ta.disabled : false };
    });
    if (state.cursor && !liveSeen) liveSeen = "流式文本光标";
    if (state.liveRows && !liveSeen) liveSeen = "live 工具活动行";
    if (state.enabled) {
      turnDone = true;
      break;
    }
    await page.waitForTimeout(100);
  }
  check("流式 live 视图在 done 前出现", !!liveSeen, liveSeen || "未抓到 live 状态");

  // done 后全量重拉：历史里出现 assistant markdown 回复且无错误条
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => {
    const main = document.querySelector("main");
    const bodies = Array.from(main?.querySelectorAll(".md-body") ?? []);
    const hasReply = bodies.some((el) => (el.textContent ?? "").trim().length > 5);
    const hasError = /发送失败|AI 调用失败/.test(main?.innerText ?? "");
    return { hasReply, hasError };
  });
  check(
    "done 后全量重拉渲染 assistant 回复",
    turnDone && after.hasReply && !after.hasError,
    `turnDone=${turnDone} reply=${after.hasReply} error=${after.hasError}`
  );

  // ===== 4. 首轮回合自动标题（轮询会话列表顶部标题变化） =====
  let titled = "";
  const titleDeadline = Date.now() + 45_000;
  while (Date.now() < titleDeadline) {
    titled = await page.evaluate(() => {
      const t = document.querySelector(".w-56 .group .truncate");
      return t?.textContent?.trim() ?? "";
    });
    if (titled && titled !== "新对话") break;
    await page.waitForTimeout(1000);
  }
  check("首轮回合后标题自动生成（非「新对话」）", !!titled && titled !== "新对话", `title=${titled}`);

  // ===== 5. 4 页 200 + pageerror =====
  for (const p of ["/", "/insights", "/routine", "/profile"]) {
    const resp = await page.goto(BASE + p, { waitUntil: "domcontentloaded" });
    check(`GET ${p} → 200`, resp.status() === 200, `status=${resp.status()}`);
    await page.waitForTimeout(600);
  }
  check("全程 pageerror=0", errors.length === 0, errors.join(" | ").slice(0, 150));

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
