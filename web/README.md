# Lumina Web — 开发进度 README

> 最后更新：2026-10-09
> 状态：**后端 Phase 10（深度分析）完成 ✅**（此前：Phase 9 长期记忆 ✅ / Phase 8 SSE ✅ / 前端二期 Phase 9-16 ✅ / 一期 8 阶段 ✅ / AI-Native 6 Phase + Phase 7 ✅）

---

## 🔬 后端 Phase 10：深度分析（2026-10-09 完成）

照片对比 + AI 周报。至此 zippy 方案用户指定范围（8/9/10）全部完成；Phase 11（语音+提醒）不做。

### 照片对比
- 迁移 v6：`photo_comparisons`（before/after FK CASCADE、result_json、model，`UNIQUE(before,after)` 做缓存，refresh 整行覆盖）+ `weekly_reports`（`UNIQUE(user,week_start)` 幂等覆盖，存 log_days）
- `lib/ai/vision.ts`：`comparePhotosViaModel`——双图 base64 一次 vision call（复用 callProvider 多图能力零 adapter 改动）；prompt = 皮肤随访对比接口，**可比性硬校验**（部位/朝向不一致 → comparable:false + reason）、泛红沿用 0-10、caveats 必填、禁医疗措辞；`normalizeComparisonResult` 字段兜底（overall 非法→unclear）
- `lib/compare.ts`：`runPhotoComparison` 共享入口（工具与路由复用：校验 → HEIC 明确报错 → 缓存 → vision → upsert）
- 工具 `compare_photos {before_photo_id, after_photo_id, refresh?}`（缓存命中 display 区分；writtenLog 启用 Phase 8 预埋的 comparison 分支）；context 准则：问好转/疗效 → list_photos 找同侧两张再 compare
- 路由 `POST/GET /api/photos/compare`（**非 agent loop**，复制 suggestions 模式；GET 带 before/after 查缓存供按钮"查看/生成"切换）
- 前端：PhotoCompare 变化摘要卡下"✨ AI 对比分析"按钮（选择变化自动探缓存）+ 结果卡（overall 徽章/delta chips/narrative/findings/caveats；comparable:false 警告卡）；MessageList ComparisonCard（前后缩略图可放大+徽章+指标）持久化渲染

### AI 周报
- `POST/GET /api/insights/report`：注入近 7 天洞察+30 天统计+14 天原始序列（前后周比较）+近期对比结论+档案画像；**小数据诚实降级**（本周记录 X/7 注入 prompt，X<4 开头明示数据不足+记录鼓励）；触发因素 |r|<0.3 必须明说证据不足；按周 upsert 覆盖
- insights 页顶部 `WeeklyReportCard`：生成/重新生成按钮 + markdown 渲染 + 周范围/记录天数/模型署名 + 历史周报折叠列表

### 验证（backend-phase10.cjs 13/13 全绿 + curl 全链路）
- curl：#1→#11 对比成功（unclear 诚实+caveats 完备）；二次调用 cached:true 且 created_at 不变；GET 缓存 hit/miss；agent 自主 list_photos→compare_photos（writtenData=comparison）；周报 2/7 天降级文案+"证据不足"；二次生成幂等覆盖仍 1 行
- UI：周报卡降级文案/重新生成按钮；对比视图按钮→结果卡（本机照片构图差异大 → **comparable:false 警告卡，正是计划要求的对抗案例**）；会话内 ComparisonCard 持久化渲染；pageerror=0
- 坑①：waitForFunction 的 options 是第三参（第二参是 arg）；坑②：legacy HEIC 照片 libvips 解不了（前端上传时已转 JPEG，仅存量有 HEIC）→ runPhotoComparison 提前检测给明确文案，UI 验证选 JPEG 日期

---

## 🧠 后端 Phase 9：长期记忆（2026-10-09 完成）

档案（archive）= 画像（肤质/过敏源/目标，update_profile 维护）；记忆（memories）= 经历/计划/偏好/感悟。单用户 ~百行规模，不用向量库，打分排序即够。

### 数据与后端
- 迁移 v5：`memories` 表（kind 五分类 fact/preference/episode/insight/plan、tags JSON、source agent/extractor/manual、importance 1-5、status active/superseded/deleted 软删）+ `idx_memories_lookup`
- `lib/db/memories.ts`：addMemory 去重合并（规范化精确匹配，或 包含+标签相交/同类 → 合并：importance+1 封顶 5、标签并集、留长文）；`getActiveMemoriesForPrompt` 打分 = importance×2 + 时效（≤7d+4 / ≤30d+2）+ 标签命中+4 / 内容命中+3，取 top10
- 新工具 `save_memory` / `search_memories`（save 返回 writtenLog `{type:"memory"}`，Phase 8 预埋的联合分支启用）
- `context.ts`：系统提示注入「相关长期记忆」块 + 准则改写（画像→update_profile，经历/计划/偏好→save_memory，回忆→search_memories）
- `memoryExtractor.ts`：回合后 fire-and-forget 提取（有 error 事件或 userText<20 字跳过；严格 JSON 含 superseded_ids 软归档旧记忆；排除当日量化数值/寒暄；整体 try/catch 绝不抛错）
- API：`GET/POST /api/memories`（status/kind/keyword 过滤 + 手动添加）、`PATCH/DELETE /api/memories/[id]`（状态切换 + 软删 204）

### 前端
- profile 页「长期记忆」分区（`MemorySection.tsx`）：按 kind 分组（计划/偏好/事实/洞察/经历排序）、来源标签（AI 记住/自动提取/手动添加）、重要度圆点、归档/恢复/删除按钮、归档视图切换、手动添加（kind 下拉 + 输入框）
- 缓存键按 status 分键 `memories:active|superseded`（`invalidateMemories()` 两档同失效）；agent 写操作后 `invalidateAfterAgentWrite` 含 memories

### 验证（backend-phase9.cjs 16/16 全绿 + curl 全链路）
- curl：会话 A 海边出差 → save_memory writtenData + plan 记忆（第三人称带时间语境、4 标签）；会话 B「我最近有什么安排」跨会话召回海边计划；对抗「泛红5痘痘3睡眠7h」只 save_log 零新记忆；「帮我记住…刺痛」→ episode 记忆；CRUD（supersede/restore/manual/DELETE 204/status+keyword+kind 过滤）全通
- UI：分区渲染/分组内容/来源标签/手动添加/归档→归档视图→恢复→软删不可见；sqlite v5 + 索引 + 软删行保留
- 坑①：useQuery 按 key 缓存，切换归档视图 key 不变拿到旧数据 → key 参数化 `memories:<status>`；坑②：档案 chip 区也有 `section[aria-label="偏好"]` → 记忆分区根加 `aria-label="长期记忆"` 限定作用域

---

## 🌊 后端 Phase 8：SSE 流式体验地基（2026-10-05 完成）

方案：`~/.claude/plans/zippy-giggling-rabin.md`（Phase 8-11，用户指定只做 8/9/10，11 语音+提醒不做）。

### 后端
- `loop.ts`：`AgentTurnParams` 加 `onEvent`（每个事件实时回调）+ `stream` 开关；`assistant_delta` 逐字事件只走 onEvent、不进 events 数组（非流式 JSON 零污染）
- `openaiCompat.ts`：`buildOpenAiBody` 加 stream 参数；新增 `createOpenAiStreamParser`（SSE 帧增量解析，tool_calls 按 index 累积拼装）
- `providers.ts`：`callProviderStream`——DeepSeek/Qwen 真流式（fetch reader 读 SSE），Gemini 非流式降级（整段一次性吐出）
- `messages/route.ts`：body 加 `stream:true` → 返回 `text/event-stream`，帧序 tool_start/tool_end/assistant_delta…/assistant_message/done（done 携带完整 turn payload）；无 stream 时 JSON 路径不变
- 新路由 `POST /api/conversations/[id]/title`：仅在 title==="新对话" 时生成（幂等），取首轮对话 chatText 生成 ≤12 字标题，激活死代码 `renameConversation()`
- `WrittenLogData` 改判别联合（log/photo_analysis/routine_completion + memory/comparison 为 9/10 预埋）；analyze_photo/complete_routine 工具返回 writtenLog

### 前端
- `client.ts`：`sendMessageStream`（fetch reader 解析 SSE 帧）+ `generateTitle`
- `useChatSession`：send 改走流式，`liveEvents`/`liveText` 实时状态；done 后仍全量重拉 + invalidate（数据流红线不变）；首轮后自动触发标题生成
- 新组件 `LiveTurnView`：live 工具活动行（spinner→对勾/警告）+ 逐字 markdown（闪烁光标）+ 无事件时三点思考
- `MessageList`：富卡片持久化渲染（以 tool result 为准，旧会话同样生效）——PhotoAnalysisCard（缩略图+指标 chip+总结）/ RoutineCheckinCard（打卡+连续天数）；照片 lightbox（AnimatePresence，无新依赖）
- `Composer`：onPaste 粘贴图片

### 验证（backend-phase8.cjs 14/14 全绿；命名避让前端一期 phase8.cjs）
- curl 实测：单 turn 79 个 assistant_delta 帧按序到达，tool_start/end 交错，done payload 完整；writtenData=[routine_completion, log]
- 标题：首次 generated:true（"泛红痘痘护肤记录"），二次幂等 generated:false
- 非流式 JSON 回归：events 无 delta/done 污染
- UI：live 工具活动行在 done 前出现；done 后全量重拉渲染；富卡片三种持久化渲染；lightbox 开关；标题自动生成；4 页 200 + pageerror=0
- 坑：live 工具行 display 文本含"已记录"会污染 done 判定 → 改用 textarea enabled 作为完成信号；合成 dispatchEvent 不触发 React onClick → 用 Playwright 语义 click(position)

---

## 🍏 前端二期重构：Apple 大字排版风 + 弹簧物理动效（2026-10-05 完成，Phase 9-16）

一期玻璃拟态风用户不满意（"要有审美/动画/过渡/动效"）。先做 4 个可交互 HTML 风格 demo 对比（`/tmp/lumina-style-demos.html`），用户选定 **② Apple 大字排版风**：浅色 `#f5f5f7` 空气感 + 深色纯黑 elevate、大字排版、弹簧物理动效。强调色保留品牌紫罗兰 `#7C5CFC`。方案：`~/.claude/plans/velvet-finding-deer.md`。

### 设计令牌（三层架构不变，只改值）
- Apple 中性色：浅 `--bg #f5f5f7 / --surface #fff / --ink #1d1d1f`；深 `--bg #000 / --surface #1c1c1e`（elevate 分层）
- 阴影三层 `--shadow-card/pop/lift`；圆角 `--radius-card 1.25rem`；大字排版 `text-display`（1.75rem / lh1.25 / ls-0.022em / 700）
- `--card-border` 语义化：浅色 transparent（阴影分层）/ 深色 hairline
- **渐变退场**：主面全部实心 `bg-accent`；`--grad-accent` 仅日历图例沿用；`--glow-*`/`--grad-bg-mesh`/`--grad-user-bubble`/`.glass-card` 全部删除
- `.glass` 收敛为仅浮动元素（移动底栏 / Composer / chat 顶栏 / 下拉），blur 16px

### 动效体系（motion@13.5，`from "motion/react"`）
- 原语层 `src/lib/motion.tsx`：`springSoft/Snappy/Bouncy` 三预设 + `FadeUp` / `StaggerItem`（cap 参数封顶延迟）/ `Pressable`（disabled 参数，按压 .88-.95）/ `Lift` / `PopIn` / `AnimatedNumber`（CountUp）/ `InView`（滚动触发 once）
- `app/providers.tsx`：`<MotionConfig reducedMotion="user" transition={springSoft}>`（reduce 语义：跳 transform 保 opacity）
- `app/(app)/template.tsx`：pathname 变化才重挂载的页面入场（无 exit 零延迟；包装 `h-full min-h-0 flex flex-col` 保 chat 高度链）
- **Dialog 退出动画状态机**：open→false 置 closing → 内容播退出 → onAnimationComplete/240ms 兜底才 `el.close()`；`onCancel` preventDefault 让 Esc 走同一流；**调用方不得条件挂载 Dialog**（ProductFormDialog 已改 open prop 常挂载 + 打开时重置表单）
- Tabs / 导航：`layoutId` 滑块与 active 药丸（桌面实心 accent 药丸、移动浮动胶囊底栏）

### 页面亮点
- **对话**：空态大字问候（1.9rem h1 + 4 张 Pressable+Lift 快捷白卡，点击直接发出）；消息流 StaggerItem 交错；user 气泡实心 accent `rounded-[1.375rem]`；Composer 胶囊输入条 + 发送钮 Pressable .88；ModelMenu AnimatePresence 进出场
- **洞察**：StatCard 数字 CountUp（format/suffix 透传）；tab 内容 FadeUp；图表卡 InView（不碰 recharts 内部）；照片网格交错 cap 12 + PhotoCard 弹簧 + Lightbox 沿用 Dialog 动画
- **护肤**：步骤交错 + 序号实心 accent + 打卡勾选 PopIn；PillGroup 胶囊 Pressable；产品网格 Stagger+Lift
- **我的**：chip 云交错 cap 15 + Pressable

### Bundle（Phase 16 构建，motion 为唯一新增运行时依赖）
shared First Load 102 kB；`/` 196 kB · `/insights` 283 kB（含 recharts）· `/routine` 194 kB · `/profile` 153 kB

### 验证（phase9-16 全绿：14/11/17/11/16/15/14/10）
- 每阶段 `scripts/verify/phaseN.cjs` Playwright DOM 级断言（computedStyle/inline style/HTTP，不截图）
- phase16 矩阵：**4 页 × 明/暗 × 正常/reduce = 16 上下文 pageerror=0**；reduce mid-animation `transform:none`、正常模式有位移（判别力）；日历渐变图例存活；红线 grep=0
- commit 链：`5fca0cc`(9) → `b6d1da5`(10) → `7dcefec`(11) → `1768e73`(12) → `0d0261f`(13) → `6219d3e`(14) → `d83ae00`(15) → (16)

---

## 🎨 前端一期重构（2026-09-30 完成，8 阶段；视觉已被二期取代，IA/原语层沿用）

## 🎨 前端彻底重构（2026-09-30 完成，8 阶段）

类 Apple 旧 UI → **新潮 AI 风**（柔和渐变 + 玻璃拟态 + 发光强调色），信息架构 6 页收敛为 4 页。后端 API / Agent 运行时 / 数据层零改动。方案存档：`~/.claude/plans/velvet-finding-deer.md`；重构前旧架构快照：`web/FRONTEND-ARCHITECTURE.md`。

### 设计系统（Tailwind v4 CSS-first 三层令牌）
- `:root` + `@media (prefers-color-scheme: dark)` 存语义值（唯一出现 hex 的地方）→ `@theme inline` 转发为工具类（`bg-surface`/`text-ink` 自动跟主题，无 `dark:` 变体）→ 组件类（`.glass`/`.glass-card`/`.md-body`/`.thinking-dot`）
- 强调色：紫罗兰 `#7C5CFC` → 天青 `#38BDF8`（135° 渐变）；暗色跟随系统；发光仅三处（主 CTA / AI 思考指示 / active 导航）
- 图表色板 `--chart-1..6` + `--chart-grid/axis/tick`（`src/lib/chartTokens.ts` 导出给 recharts）；分类 chip `--cat-*` ×8
- 字体：next/font Inter + Noto Sans SC；`lang="zh-CN"`

### 信息架构（6 → 4 页）
对话 `/` · 洞察 `/insights`（趋势/相关性/日历/**照片**四 tab，吸收时间线）· 护肤 `/routine`（早安/晚安/**产品库**/AI 建议，吸收产品页）· 我的 `/profile`（档案 + 模型设置 + 关于）。tab 状态进 URL（`?tab=`，可刷新可分享）；`/timeline`、`/products` 重定向保留。

### 组件层（手写原语，不引 shadcn/Radix）
- `src/components/ui/`：button / card / input(Input·Textarea·Select) / chip / tabs / dialog(原生 `<dialog>`+showModal，免费 top-layer/Esc/焦点圈定，含 ConfirmDialog) / page-header / stat-card / empty-state / error-banner / spinner / app-nav
- 图标：lucide-react（emoji 只留内容层：问候语、类别图标）
- Chat 重构：`features/chat/hooks/`（useConversations/useChatSession/usePhotoUpload/useSyncInbox）+ `lib/api/keys.ts` 缓存键工厂；assistant 无气泡 AI 原生排版（accent 竖条 + markdown）、工具活动块可折叠、思考三点呼吸
- 数据层机制不变：自研 useQuery/useMutation（模块级 Map 缓存 + invalidate）

### 各阶段
1. 令牌体系与暗色基础设施 2. UI 原语层 3. IA 收敛 + 玻璃导航 + 路由重定向 4. Chat 全面重做 5. 洞察吸收时间线 + 图表令牌化（**var() SVG 属性兼容性实测通过**，无需注入回退）6. 护肤三合一 + window.confirm 清零 7. 档案页「我的」+ chip 色板 8. 旧令牌体系下线（`--lumina-*` grep=0）+ focus-visible 兜底环 + 页面进场动画 + `color-scheme` 滚动条

### 验证记录（Playwright DOM 级，脚本在 `web/scripts/verify/phaseN.cjs`）
- phase3 17/17（导航/重定向/移动底栏/暗色 glass）、phase4 13/13（真实发消息全链路/工具标签/移动抽屉）、phase5 16/16（tab×URL / **dark 下 recharts 三色令牌切换实测** / 照片三模式 + 灯箱）、phase6 22/22（产品增改删 / ConfirmDialog 无 window.confirm / 步骤排序打卡 / Esc+遮罩）、phase7 8/8（8 类 chip / 暗色变色实测）、phase8（旧令牌 grep=0 / 四页明暗 pageerror=0）
- 明确不做：RSC 迁移、换数据层、乐观更新回滚、SSE/富卡片（见 Phase 8-11 方案）、虚拟滚动、E2E 框架

---

## ✨ Phase 7 — 洞察 / 产品 / 流程三页面移植 + 旧 Python 清理（2026-09-17 完成）

将旧版 Streamlit 三块死代码功能移植为 AI-Native 架构下的正式页面，并清理全部旧 Python 代码。方案存档：`~/.claude/plans/fancy-gliding-sunrise.md`。

### 数据层（migration v4）
- **products 表重建**：v1 遗留表（无 user_id、缺字段）→ `products_legacy`，新表含 user_id/brand/category/price/is_active 等，全字段中文类别（`lib/constants.ts` 规范值）
- **routine_steps 表新建**：`product_id` FK（ON DELETE SET NULL，删除产品步骤文本保留）+ 冗余 `product_name`/`category` 支持自由文本步骤
- **routine_completions 表新建**：UNIQUE(user_id, routine_type, completion_date) 幂等打卡
- 新数据模块：`lib/db/products.ts` / `routine.ts` / `insights.ts`（服务端计算全部图表数据：趋势/3点均线/分布/Pearson 相关/触发因素/28 天日历）

### API（8 个新路由）
`/api/insights`（GET）、`/api/products`（GET/POST）+ `[id]`（PATCH/DELETE）、`/api/routine`（GET）、`/api/routine/steps`（POST）+ `[id]`（PATCH 含 swap_with 交换排序/DELETE）、`/api/routine/completions`（POST 幂等）、`/api/routine/suggestions`（POST —— 一次性专家提示词，注入真实档案 + 在用产品 + 30 天统计，比旧版自由文本更聪明）

### 前端（recharts ^3，React 19 兼容）
- `/insights` 洞察页：4 统计卡 + 趋势（双线/睡眠面积图/泛红分布/移动均线）/ 相关性（睡眠-泛红/痘痘散点 + r 判读 + 饮食触发因素横向条形图）/ 28 天日历热力图
- `/products` 产品页：统计卡、筛选（状态/类别/搜索）、CRUD（共用弹窗表单）
- `/routine` 流程页：早安/晚安步骤编辑器（↑↓ 重排、产品选择或自由文本）、打卡 + 连续天数、AI 建议（档案预填 + markdown 渲染）

### Agent 工具（8 → 11 个）
新增 `list_products` / `get_routine` / `complete_routine`（注册于 `tools/index.ts`，提示词准则同步更新）—— 聊天中可直接问"我在用什么护肤品"、"今晚护肤做完了"。

### 清理
根目录全部 Python 代码已删（git rm，历史可找回）：`app.py`、`ui_*.py`、`ai_advisor.py`、`database.py`、`dermaguard/`、`utils/`、`tests/`、`pyproject.toml`、`requirements.txt`、`USER_MANUAL.md`、`.claude/skills/dermaguard-*.md`。根目录现仅剩 `.env`、`data/`、`images/`、`web/`、文档。

### 验证记录
- `tsc --noEmit` 干净；`next build` 通过（新页面全部预渲染）
- v4 迁移验证：schema_migrations 含 4，六张新/改名表就位
- curl 全链路：insights 计算（5 条日志数据正确）、产品 CRUD + 4 个负例 400、routine 步骤/交换/幂等打卡/streak=1、产品删除后步骤 FK 置 NULL 保文本、AI 建议端点返回完整 markdown（成功注入芒果过敏档案 + 今日数据）
- Playwright DOM 级验证 18/18 通过（侧栏 6 项导航 / 三页面渲染 / recharts SVG / 产品增删流 / 流程步骤增删打卡 / AI 表单校验）
- 聊天实测："我现在在用哪些护肤品？" → Agent 调 `list_products` → 结合档案正确回答

---

## 🤖 AI-Native 重构（已完成，2026-09-16）

应用已从"提示词驱动"重构为 **tool-calling Agent 运行时**：AI 通过结构化工具直接读写应用（日志/照片/档案/统计），彻底替代 `[LOG_DATA]` 文本协议。完整方案存档见 Claude 会话计划文件（`~/.claude/plans/immutable-juggling-hammock.md`）。

**总体决策**：DeepSeek 先行（deepseek-chat 支持 function calling）保留 Qwen/Gemini 适配器；对话界面为核心入口，时间线/档案为数据视图；schema 已重新设计并迁移（**迁移前备份：`data/dermaguard.db.bak`**）。

### 各阶段状态（全部完成）

- **Phase 0** ✅：`lib/dates.ts` 日期归口；zod v4；默认 provider 切 deepseek；`supportsTools` 能力标记
- **Phase 1** ✅：migration-on-boot（v1/v2/v3）；photos 一等公民表（历史照片回填）；logs 重建（部分更新 upsertLog，无兜底值污染）；conversations/messages 表；旧表留存 `logs_legacy`
- **Phase 2** ✅：类型化 `callProvider`（判别联合错误）；openaiCompat + gemini 适配器（工具调用双向映射）；DeepSeek tool_calls 真机验证通过
- **Phase 3** ✅：Agent Runtime（`lib/agent/`：loop + context + 8 工具：query_logs / get_log_stats / get_today_context / save_log / list_photos / analyze_photo / get_profile / update_profile）；curl 全链路验证通过（记日志无污染/趋势真实数字/档案记忆/看图降级说明/连续工具调用）
- **Phase 4** ✅：conversations/photos 新 API 路由；`/api/images?id=`；重启持久化验证通过
- **Phase 5** ✅：前端重建——Chat 为首页（会话列表 + 工具活动条 + 内联数据卡片 + 照片拖入对话）；`lib/api/` 类型化客户端 + useQuery/useMutation；ModelProvider 响应式模型选择；timeline/profile 迁入 features/ 并改用 hooks；组件内 hex 全换 CSS 变量（globals.css 补 `--lumina-chip-*` 色板）；窄屏无溢出。Playwright DOM 级验证通过
- **Phase 6** ✅：已删除 `api/quicklog`、`api/capture`、旧 `lib/ai/index.ts`、`addLog`/`upsertLogFromAi` 旧函数、`QuickLogExtracted`/`CaptureAnalysis`/`ChatMessage` 旧类型、`/api/images?p=` 兼容参数；`next build` 通过；全量回归通过（三页面 200 / 旧路由 404 / 时间线照片 `?id=` 全渲染 / agent 真实调用正常）

### 注意
- DB 已迁移，`schema_migrations` 幂等勿删；回滚用 `data/dermaguard.db.bak`
- 运行 `next build` 前先停掉 dev server（共写 `.next` 会让 dev 报 vendor-chunks ENOENT）
- `updateLogHealthData` 仍被 `sync-inbox` 使用，是唯一保留的旧签名函数

---

## 📌 项目背景

Lumina（面部效果诊断）原为 Python + Streamlit 应用。2026-09 已完成向 **Next.js 全栈（React 19 + TypeScript + Tailwind v4）** 的整体重构，代码位于 `web/`，纯 TypeScript、零 Python 依赖。旧 Python 代码已于 Phase 7（2026-09-17）全部删除，git 历史可找回。

## 🚀 快速开始

```bash
cd web
npm install        # 首次
npm run dev        # 开发模式，http://localhost:3000
# 或
npm run build && npm run start   # 生产模式
```

- **无需登录**，打开即用（单用户模式）
- 数据：直接读写根目录 `data/dermaguard.db` + `images/`（历史数据完整保留）
- 密钥：读取根目录 `.env`（`DASHSCOPE_API_KEY` / `GOOGLE_API_KEY` / `DEEPSEEK_API_KEY` / `QWEN_MODEL` / `GEMINI_API_ENDPOINT`）

---

## 🗃️ 历史：初始 Next.js 重构（2026-09 上旬，已被 AI-Native 重构取代）

最初的重构轮次（脚手架 / `lib/db.ts` 数据层移植 / 三家 Provider / 首页+Quick Log `[LOG_DATA]` 协议 / 图片服务 / 移除账号体系），其中大部分实现已被上方 AI-Native 重构（Phase 0-6）替换：`[LOG_DATA]` 文本协议 → tool-calling、`lib/db.ts` → `lib/db/` 模块、QuickLogExperience → Chat。详细历史见 git log 与 `~/.claude/plans/immutable-juggling-hammock.md`。

---

## 🧪 验证状态

| 功能 | 状态 |
|---|---|
| 六页面（对话/时间线/洞察/产品/流程/档案） | ✅ 已验证（Playwright DOM 级 18/18，2026-09-17） |
| 历史日志/照片/档案读取 | ✅ 已验证 |
| 图片服务 + 路径穿越防护 | ✅ 已验证 |
| DeepSeek Agent 全链路（11 工具，含 list_products 实测） | ✅ 已验证（真实 API 调用成功） |
| Routine AI 建议（档案+产品+统计注入） | ✅ 已验证（真实 API 调用成功） |
| iCloud 收件箱同步 | ✅ 已验证（含归档） |
| **多模态照片分析（deepseek-flash V4.1 + analyze_photo）** | ✅ 已验证（2026-09-17 真机：照片 #11 分析成功并持久化，v4-pro 纯文本降级正常） |

## ⚠️ 已知问题（恢复开发时先看这里）

1. **DeepSeek 模型线已更新（2026-09-17）**：API 只剩 `deepseek-flash`（= V4.1-Flash，**多模态** + 工具调用，已实测看图/分析全链路）和 `deepseek-v4-pro`（纯文本 + 工具调用）。旧 `deepseek-chat` 会被 API 静默重定向到 flash，目录中已移除，**默认模型已切换为 deepseek-flash**。`GOOGLE_API_KEY` 仍失效；DashScope 可用（qwen-vl 路线同样就绪）
2. 旧库中 1 个 HEIC 文件（2026-01-19）在时间线显示占位图（libvips 预编译版不能解码 H.265 HEIC），不影响其他功能
3. build 时有一个无害警告：检测到多个 lockfile（上级目录 `AI agnets/package-lock.json`），可通过设置 `outputFileTracingRoot` 消除

## 📋 待办 / 下一步建议

- [x] ~~真机验证多模态照片分析~~（✅ 2026-09-17 已用 deepseek-flash 验证通过）
- [ ] 换新 Gemini key（可选，当前 DeepSeek flash 已覆盖文本+视觉，qwen-vl 备用）

## 🗺️ 关键文件索引

```
web/src/
├── app/
│   ├── page.tsx                    # 根路径 → 首页（Chat）
│   ├── (app)/layout.tsx            # 侧边栏布局
│   ├── (app)/home|timeline|insights|products|routine|profile/  # 六个页面（薄壳，逻辑在 features/）
│   └── api/
│       ├── conversations/[...]     # 会话 + messages（agent 回合）
│       ├── photos/ + images/       # 照片上传 / 文件服务
│       ├── logs/                   # 日志+照片平铺列表（时间线数据源）
│       ├── insights/               # 洞察页数据（服务端计算全部图表数据）
│       ├── products/[...]          # 产品 CRUD
│       ├── routine/[...]           # 流程步骤/打卡/AI 建议
│       ├── archive/ + models/      # 档案 / 模型目录
│       └── sync-inbox/             # iCloud 收件箱睡眠数据同步
├── lib/
│   ├── agent/                      # ★ Agent 运行时（loop + context + 11 工具）
│   ├── ai/                         # providers.ts(callProvider/chatText) + adapters/
│   ├── db/                         # index.ts + migrations.ts(v1-v4) + conversations.ts
│   │                               # + products.ts + routine.ts + insights.ts
│   ├── api/                        # 类型化 client + hooks
│   ├── constants.ts                # 产品类别/流程类型中文规范值
│   ├── dates.ts / paths.ts / env.ts
│   └── modelSelection.ts
├── features/
│   ├── chat/                       # 对话首页（SessionList/MessageList/Composer）
│   ├── timeline/TimelineGallery.tsx
│   ├── insights/                   # InsightsView + TrendCharts + CorrelationCharts + CalendarHeatmap
│   ├── products/                   # ProductsView + ProductFormDialog
│   ├── routine/                    # RoutineView + RoutineEditor + AiSuggestions
│   └── profile/ProfileView.tsx
└── components/ui/                  # Sidebar / ModelSelector / ModelProvider
```

## 🔧 环境变量参考

| 变量 | 说明 | 默认 |
|---|---|---|
| `LUMINA_ROOT` | 数据根目录 | `web/` 的上级 |
| `LUMINA_INBOX_DIR` | 健康数据收件箱 | iCloud `DermaGuard/inbox` → `data/inbox` |
| `GEMINI_API_ENDPOINT` | 设为任意非 false 值启用 Gemini 代理 | 直连 googleapis |

---

**Lumina** - Your Skin, Elevated ✨
