// 阶段 5 验证：洞察页（tabs×URL 同步 / recharts 令牌 / dark var() 实测 / 日历渐变 / 照片三模式 + 灯箱）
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
  await page.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);

  // 1. 四个 tab（role=tab）渲染
  const tabLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button[role="tab"]')).map((b) => b.textContent.trim())
  );
  check(
    "洞察页 4 个 tab 渲染",
    ["趋势", "相关性", "日历", "照片"].every((t) => tabLabels.includes(t)),
    tabLabels.join("/")
  );

  // 2. 趋势 tab：recharts 渲染出 svg path
  const pathCount = await page.evaluate(() => document.querySelectorAll(".recharts-surface path").length);
  check("趋势图表 svg path > 0", pathCount > 0, `paths=${pathCount}`);

  // 3. var() 实测（本阶段核心验证）：light 下数据点 fill / 网格 stroke 解析为 rgb
  //    （recharts 3 移除了 recharts-curve class；单点数据不画曲线，故用 dot + gridline 测）
  const probePaints = () =>
    page.evaluate(() => {
      const dot = document.querySelector(".recharts-surface circle.recharts-dot");
      const grid = document.querySelector(".recharts-cartesian-grid line");
      const bar = document.querySelector(".recharts-rectangle");
      return {
        dotFill: dot ? getComputedStyle(dot).fill : null,
        dotAttr: dot ? dot.getAttribute("fill") : null,
        gridStroke: grid ? getComputedStyle(grid).stroke : null,
        barFill: bar ? getComputedStyle(bar).fill : null,
      };
    });
  const light = await probePaints();
  check(
    "light 模式 var() 解析为 rgb（dot/grid/bar）",
    [light.dotFill, light.gridStroke, light.barFill].every((v) => v && v.startsWith("rgb")),
    `dot=${light.dotFill} grid=${light.gridStroke} bar=${light.barFill}`
  );

  // 4. dark 模式三色全部变化（暗色令牌生效）
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(400);
  const dark = await probePaints();
  const allChanged =
    dark.dotFill !== light.dotFill &&
    dark.gridStroke !== light.gridStroke &&
    dark.barFill !== light.barFill;
  check(
    "dark 模式 dot/grid/bar 全部切换暗色令牌",
    [dark.dotFill, dark.gridStroke, dark.barFill].every((v) => v && v.startsWith("rgb")) && allChanged,
    `dot=${dark.dotFill} grid=${dark.gridStroke} bar=${dark.barFill}`
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForTimeout(300);

  // 5. Tooltip glass 风格：悬停图表出现 tooltip，背景解析为 surface 色
  const chartBox = await page.locator(".recharts-surface").first().boundingBox();
  if (chartBox) {
    await page.mouse.move(chartBox.x + chartBox.width / 2, chartBox.y + chartBox.height / 2);
    await page.waitForTimeout(500);
  }
  const tooltipBg = await page.evaluate(() => {
    const tip = document.querySelector(".recharts-default-tooltip");
    return tip ? getComputedStyle(tip).backgroundColor : null;
  });
  check("悬停出现 glass Tooltip", !!tooltipBg && tooltipBg.startsWith("rgb"), String(tooltipBg));

  // 6. tab×URL 同步：点「相关性」→ URL 带 tab=correlations
  await page.click('button[role="tab"]:has-text("相关性")');
  await page.waitForTimeout(600);
  check("点 tab 后 URL 同步 ?tab=correlations", page.url().includes("tab=correlations"), page.url());

  // 7. 相关性 tab：r 值文案或数据不足提示出现
  const corrText = await page.evaluate(() => document.body.innerText);
  check(
    "相关性内容渲染（r 值或引导文案）",
    corrText.includes("r =") || corrText.includes("才能计算相关性")
  );

  // 8. 日历 tab：已记录格是渐变背景
  await page.click('button[role="tab"]:has-text("日历")');
  await page.waitForTimeout(600);
  const calInfo = await page.evaluate(() => {
    const cells = Array.from(document.querySelectorAll(".aspect-square"));
    const grad = cells.some((c) => getComputedStyle(c).backgroundImage.includes("linear-gradient"));
    return { cells: cells.length, grad };
  });
  check("日历格渲染且有渐变「已记录」格", calInfo.cells >= 28 && calInfo.grad, `cells=${calInfo.cells}`);

  // 9. 照片 tab：URL 直达 + 双 Tabs（范围/模式）+ 网格图片
  await page.goto(BASE + "/insights?tab=photos", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const photoInfo = await page.evaluate(() => {
    const tablists = document.querySelectorAll('[role="tablist"]').length;
    const imgs = document.querySelectorAll('img[loading="lazy"]').length;
    const empty = document.body.innerText.includes("还没有照片");
    return { tablists, imgs, empty };
  });
  check("照片 tab 双 Tabs（范围+模式）", photoInfo.tablists >= 2, `tablists=${photoInfo.tablists}`);
  check(
    "照片网格渲染（或空态）",
    photoInfo.imgs > 0 || photoInfo.empty,
    `imgs=${photoInfo.imgs} empty=${photoInfo.empty}`
  );

  if (photoInfo.imgs > 0) {
    // 10. 灯箱：点第一张 → dialog[open]，Esc 关闭
    await page.click('img[loading="lazy"]');
    const lightboxOpen = await page
      .waitForSelector("dialog[open]", { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    check("点击照片打开灯箱 Dialog", lightboxOpen);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    const lightboxClosed = await page.evaluate(() => !document.querySelector("dialog[open]"));
    check("Esc 关闭灯箱", lightboxClosed);

    // 11. 对比模式：两个日期 select 或数据不足提示
    await page.click('button[role="tab"]:has-text("对比")');
    await page.waitForTimeout(600);
    const compareInfo = await page.evaluate(() => {
      const selects = document.querySelectorAll("select").length;
      const notice = document.body.innerText.includes("至少两个不同日期");
      const summary = document.body.innerText.includes("变化摘要");
      return { selects, notice, summary };
    });
    check(
      "对比模式渲染（selects 或提示）",
      compareInfo.selects >= 2 || compareInfo.notice,
      `selects=${compareInfo.selects} notice=${compareInfo.notice} summary=${compareInfo.summary}`
    );

    // 12. 时间线模式：横向日期卡组
    await page.click('button[role="tab"]:has-text("时间线")');
    await page.waitForTimeout(600);
    const snapCards = await page.evaluate(
      () => document.querySelectorAll(".snap-start").length
    );
    check("时间线模式日期卡渲染", snapCards > 0, `cards=${snapCards}`);
  }

  // 13. 旧路由重定向仍生效
  const resp = await page.goto(BASE + "/timeline", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  check(
    "/timeline → /insights?tab=photos 重定向",
    page.url().includes("/insights") && page.url().includes("tab=photos"),
    page.url()
  );

  // 14. 移动端 375px：洞察页无横向滚动
  const m = await browser.newPage({ viewport: { width: 375, height: 700 } });
  await m.goto(BASE + "/insights", { waitUntil: "domcontentloaded" });
  await m.waitForTimeout(2000);
  const noHScrollM = await m.evaluate(() => document.documentElement.scrollWidth <= 375);
  check("375px 洞察页无横向滚动", noHScrollM);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
