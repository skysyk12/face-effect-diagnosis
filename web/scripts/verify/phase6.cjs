// 阶段 6 验证：护肤页（tabs×URL / 产品增改删全流程 / ConfirmDialog 替代 window.confirm /
// 步骤增删+排序 / 打卡状态 / Esc+遮罩关 Dialog / AI 建议表单）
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

const TEST_PRODUCT = "验证测试产品P6";
const TEST_PRODUCT_RENAMED = "验证测试产品P6改";
const TEST_STEP_1 = "验证步骤P6甲";
const TEST_STEP_2 = "验证步骤P6乙";

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // 若代码误用 window.confirm 会被此桩捕获
  await page.addInitScript(() => {
    window.__confirmCalled = false;
    window.confirm = () => {
      window.__confirmCalled = true;
      return false;
    };
  });
  await page.goto(BASE + "/routine", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);

  // 1. 四个 tab 渲染
  const tabLabels = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button[role="tab"]')).map((b) => b.textContent.trim())
  );
  check(
    "护肤页 4 个 tab 渲染",
    ["早安流程", "晚安流程", "产品库", "AI 建议"].every((t) => tabLabels.includes(t)),
    tabLabels.join("/")
  );

  // 2. 连续打卡卡渲染
  const streakOk = await page.evaluate(() => document.body.innerText.includes("天连续"));
  check("连续打卡统计卡渲染", streakOk);

  // ===== 产品库：增改删全流程 =====
  await page.click('button[role="tab"]:has-text("产品库")');
  await page.waitForTimeout(800);
  check("产品库 tab URL 同步", page.url().includes("tab=products"), page.url());

  // 3. 统计卡 + 添加按钮
  const statsOk = await page.evaluate(() => {
    const t = document.body.innerText;
    return t.includes("全部产品") && t.includes("使用中") && t.includes("本月新增");
  });
  check("产品统计卡渲染", statsOk);

  // 4. 添加产品：Dialog 打开 → 填名称 → 保存 → 列表出现
  await page.click('button:has-text("添加产品")');
  const addDialog = await page
    .waitForSelector("dialog[open]", { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  check("添加产品 Dialog 打开", addDialog);
  await page.fill("dialog[open] input", TEST_PRODUCT);
  await page.click('dialog[open] button:has-text("保存")');
  await page.waitForTimeout(1500);
  const created = await page.evaluate(
    (name) => document.body.innerText.includes(name),
    TEST_PRODUCT
  );
  check("产品创建成功并出现在列表", created);

  // 5. 编辑该产品：改名保存
  const editClicked = await page.evaluate((name) => {
    const cards = Array.from(document.querySelectorAll(".grid > div"));
    const card = cards.find((c) => c.textContent.includes(name));
    const btn = card && Array.from(card.querySelectorAll("button")).find((b) => b.textContent === "编辑");
    if (btn) { btn.click(); return true; }
    return false;
  }, TEST_PRODUCT);
  check("找到产品卡片并点编辑", editClicked);
  await page.waitForSelector("dialog[open]", { timeout: 4000 });
  await page.fill("dialog[open] input", TEST_PRODUCT_RENAMED);
  await page.click('dialog[open] button:has-text("保存")');
  await page.waitForTimeout(1500);
  const renamed = await page.evaluate(
    (name) => document.body.innerText.includes(name),
    TEST_PRODUCT_RENAMED
  );
  check("产品改名保存成功", renamed);

  // 6. 删除：ConfirmDialog（非 window.confirm）→ 确认 → 列表消失
  await page.evaluate((name) => {
    const cards = Array.from(document.querySelectorAll(".grid > div"));
    const card = cards.find((c) => c.textContent.includes(name));
    const btn = card && Array.from(card.querySelectorAll("button")).find((b) => b.textContent === "删除");
    btn && btn.click();
  }, TEST_PRODUCT_RENAMED);
  const confirmDialog = await page
    .waitForSelector("dialog[open]", { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  check("删除走 ConfirmDialog（原生 dialog）", confirmDialog);
  const confirmText = await page.evaluate(() => {
    const d = document.querySelector("dialog[open]");
    return d ? d.textContent : "";
  });
  check("ConfirmDialog 显示产品名与危险确认", confirmText.includes(TEST_PRODUCT_RENAMED) && confirmText.includes("删除"));
  await page.click('dialog[open] button:has-text("删除")');
  await page.waitForTimeout(1500);
  const deleted = await page.evaluate(
    (name) => !document.body.innerText.includes(name),
    TEST_PRODUCT_RENAMED
  );
  check("产品删除成功", deleted);
  const confirmCalled = await page.evaluate(() => window.__confirmCalled);
  check("全程未调用 window.confirm", !confirmCalled);

  // 7. Esc 关闭 Dialog + 遮罩点击关闭
  await page.click('button:has-text("添加产品")');
  await page.waitForSelector("dialog[open]", { timeout: 4000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const escClosed = await page.evaluate(() => !document.querySelector("dialog[open]"));
  check("Esc 关闭产品 Dialog", escClosed);
  await page.click('button:has-text("添加产品")');
  await page.waitForSelector("dialog[open]", { timeout: 4000 });
  await page.mouse.click(20, 400); // 遮罩区域（dialog 外）
  await page.waitForTimeout(400);
  const backdropClosed = await page.evaluate(() => !document.querySelector("dialog[open]"));
  check("点遮罩关闭产品 Dialog", backdropClosed);

  // ===== 流程步骤：增删 + 排序 =====
  await page.click('button[role="tab"]:has-text("晚安流程")');
  await page.waitForTimeout(1000);

  // 8. 添加两个自定义步骤
  async function addStep(name) {
    await page.click('button:has-text("添加步骤")');
    await page.waitForTimeout(400);
    // 有在用产品时默认「从产品清单选择」，取消勾选走自定义
    const cb = await page.$('input[type="checkbox"]');
    if (cb) {
      const checked = await cb.isChecked();
      if (checked) await cb.click();
    }
    await page.fill('input[placeholder="如：温和洁面"]', name);
    await page.click('button:has-text("添加")');
    await page.waitForTimeout(1200);
  }
  await addStep(TEST_STEP_1);
  await addStep(TEST_STEP_2);
  const stepsAdded = await page.evaluate(
    ([a, b]) => document.body.innerText.includes(a) && document.body.innerText.includes(b),
    [TEST_STEP_1, TEST_STEP_2]
  );
  check("两个验证步骤添加成功", stepsAdded);

  // 9. 排序按钮：乙上移一位（aria-label 选择器）
  const orderBefore = await page.evaluate(
    ([a, b]) => {
      const t = document.body.innerText;
      return t.indexOf(a) < t.indexOf(b);
    },
    [TEST_STEP_1, TEST_STEP_2]
  );
  const moveCard = page.locator(".space-y-3 > div", { hasText: TEST_STEP_2 }).first();
  const moveBtn = await moveCard
    .locator('button[aria-label="上移"]')
    .click()
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(1200);
  const orderAfter = await page.evaluate(
    ([a, b]) => {
      const t = document.body.innerText;
      return t.indexOf(b) < t.indexOf(a);
    },
    [TEST_STEP_1, TEST_STEP_2]
  );
  check("步骤上移排序生效", moveBtn && orderBefore && orderAfter);

  // 10. 删除两个验证步骤（还原现场）——locator 自动等待可点击，删后等文本消失
  for (const name of [TEST_STEP_1, TEST_STEP_2]) {
    const card = page.locator(".space-y-3 > div", { hasText: name }).first();
    await card
      .locator('button[aria-label="删除步骤"]')
      .click()
      .catch(() => {});
    await page
      .waitForFunction((n) => !document.body.innerText.includes(n), name, { timeout: 5000 })
      .catch(() => {});
  }
  const stepsRemoved = await page.evaluate(
    ([a, b]) => !document.body.innerText.includes(a) && !document.body.innerText.includes(b),
    [TEST_STEP_1, TEST_STEP_2]
  );
  check("验证步骤已删除（现场还原）", stepsRemoved);

  // 11. 打卡按钮状态（若今日未打卡则点击翻转；已打卡则断言禁用态）
  const completeState = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent.includes("记录今日完成") || b.textContent.includes("今日已完成")
    );
    return btn ? { text: btn.textContent.trim(), disabled: btn.disabled } : null;
  });
  if (completeState && completeState.text.includes("记录今日完成")) {
    await page.click('button:has-text("记录今日完成")');
    await page.waitForTimeout(1500);
    const flipped = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent.includes("今日已完成")
      );
      return !!btn && btn.disabled;
    });
    check("打卡翻转：记录完成 → 今日已完成(禁用)", flipped);
  } else {
    check(
      "打卡按钮状态正确（今日已打卡为禁用态）",
      !!completeState && completeState.disabled === true,
      completeState ? completeState.text : "按钮不存在"
    );
  }

  // ===== AI 建议 tab =====
  await page.click('button[role="tab"]:has-text("AI 建议")');
  await page.waitForTimeout(1000);
  const aiForm = await page.evaluate(() => {
    const t = document.body.innerText;
    const submit = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("生成专属流程建议")
    );
    return {
      hasGroups: t.includes("肤质") && t.includes("主要困扰") && t.includes("预算水平"),
      submitDisabledInitially: submit ? submit.disabled : null,
    };
  });
  check("AI 建议表单渲染（三组选项）", aiForm.hasGroups);
  // 若 archive 预填了困扰，按钮初始可能是 enabled——两种都合法，只断言能切换
  const toggleWorks = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) => b.textContent === "泛红");
    if (!btn) return false;
    btn.click();
    return true;
  });
  await page.waitForTimeout(300);
  const submitNow = await page.evaluate(() => {
    const submit = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent.includes("生成专属流程建议")
    );
    return submit ? submit.disabled : null;
  });
  check(
    "困扰胶囊可切换且提交按钮状态联动",
    toggleWorks && submitNow !== aiForm.submitDisabledInitially,
    `initial=${aiForm.submitDisabledInitially} after=${submitNow}`
  );

  // 12. /products 重定向仍生效
  await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  check(
    "/products → /routine?tab=products 重定向",
    page.url().includes("/routine") && page.url().includes("tab=products"),
    page.url()
  );

  // 13. 移动端 375px 无横向滚动
  const m = await browser.newPage({ viewport: { width: 375, height: 700 } });
  await m.goto(BASE + "/routine", { waitUntil: "domcontentloaded" });
  await m.waitForTimeout(2000);
  const noHScrollM = await m.evaluate(() => document.documentElement.scrollWidth <= 375);
  check("375px 护肤页无横向滚动", noHScrollM);

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} 通过`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error("验证脚本异常：", e.message);
  process.exit(1);
});
