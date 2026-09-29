// 阶段 4 验证：Chat 重构——会话列表/发送全链路/工具标签/折叠工具块/composer glow/移动抽屉/模型弹层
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
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);

  // 1. 会话列表渲染（新对话按钮）
  const hasNewBtn = await page.evaluate(() =>
    Array.from(document.querySelectorAll("button")).some((b) =>
      b.textContent.includes("新对话")
    )
  );
  check("会话列表渲染（新对话按钮）", hasNewBtn);

  // 2. header 有模型弹层按钮
  const modelBtn = await page.evaluate(() =>
    Array.from(document.querySelectorAll("button")).some((b) => b.textContent.includes("·"))
  );
  check("header 模型入口存在", modelBtn);

  // 3. 模型弹层：点击出现两个 select
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("·")
    );
    btn && btn.click();
  });
  let menuSelects = 0;
  try {
    await page.waitForSelector(".glass-card select", { timeout: 5000 });
    menuSelects = await page.evaluate(
      () => document.querySelectorAll(".glass-card select").length
    );
  } catch {}
  check("模型弹层展开含 2 个 select", menuSelects >= 2, `selects=${menuSelects}`);
  await page.keyboard.press("Escape");
  await page.mouse.click(640, 300); // 点外部关闭

  // 4. 真实发送：乐观气泡 → 思考指示 → 助手 markdown 回复，无错误条
  await page.fill("textarea", "你好");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const optimistic = await page.evaluate(() =>
    document.body.innerText.includes("你好")
  );
  check("乐观 user 气泡即时出现", optimistic);

  // 思考指示器（三点）
  const thinkingSeen = await page
    .waitForSelector(".thinking-dot", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  check("思考指示器（三点呼吸）出现", thinkingSeen);

  // 等助手回复（DeepSeek 真实调用，最长 90s）
  const replyOk = await page
    .waitForFunction(
      () => {
        const rows = document.querySelectorAll(".md-body");
        return rows.length > 0 && document.body.innerText.includes("正在思考") === false
          ? Array.from(rows).some((r) => r.textContent.trim().length > 2)
          : false;
      },
      { timeout: 90000 }
    )
    .then(() => true)
    .catch(() => false);
  check("助手 markdown 回复出现（真实 Agent 回合）", replyOk);

  const errorShown = await page.evaluate(() =>
    document.body.innerText.includes("发送失败")
  );
  check("发送后无错误条", !errorShown);

  // 5. 工具块折叠形态 + 工具标签中文化（历史会话中如有工具调用）
  const toolBlockInfo = await page.evaluate(() => {
    const text = document.body.innerText;
    const collapsed = /调用了 \d+ 个工具/.test(text);
    const rawNames = [
      "query_logs", "get_log_stats", "get_today_context", "save_log",
      "list_photos", "analyze_photo", "get_profile", "update_profile",
      "list_products", "get_routine", "complete_routine",
    ].filter((n) => text.includes(n));
    return { collapsed, rawNames };
  });
  check(
    "工具块折叠形态或本会话无工具调用（raw 英文名不出现）",
    toolBlockInfo.rawNames.length === 0,
    toolBlockInfo.rawNames.join(",") || (toolBlockInfo.collapsed ? "折叠块存在" : "无工具块")
  );

  // 6. composer focus glow
  await page.focus("textarea");
  const glow = await page.evaluate(() => {
    const bar = document.querySelector("textarea")?.closest(".glass");
    return bar ? getComputedStyle(bar).boxShadow : "none";
  });
  check("composer focus 时 glow 阴影", glow !== "none" && glow.includes("rgb"), glow.slice(0, 60));

  // 7. user 气泡是渐变背景
  const bubbleGrad = await page.evaluate(() => {
    const bubbles = Array.from(document.querySelectorAll("div")).filter(
      (d) => d.style.background && d.style.background.includes("grad-user-bubble")
    );
    return bubbles.length > 0;
  });
  check("user 气泡渐变背景", bubbleGrad);

  // 8. 移动端 375px：会话抽屉（Dialog）
  const m = await browser.newPage({ viewport: { width: 375, height: 700 } });
  await m.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await m.waitForTimeout(1500);
  await m.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.title === "会话列表"
    );
    btn && btn.click();
  });
  const dialogOpen = await m
    .waitForSelector("dialog[open]", { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  check("移动端会话抽屉 Dialog 打开", dialogOpen);
  // Esc 关闭
  await m.keyboard.press("Escape");
  await m.waitForTimeout(400);
  const dialogClosed = await m.evaluate(() => !document.querySelector("dialog[open]"));
  check("Esc 关闭会话抽屉", dialogClosed);
  const noHScrollM = await m.evaluate(() => document.documentElement.scrollWidth <= 375);
  check("375px 聊天页无横向滚动", noHScrollM);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
