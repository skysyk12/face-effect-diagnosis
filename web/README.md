# Lumina Web — 开发进度 README

> 最后更新：2026-09-17
> 状态：**AI-Native 重构 6 Phase + Phase 7（洞察/产品/流程移植 + Python 清理）全部完成 ✅**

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

Lumina（面部效果诊断）原为 Python + Streamlit 应用。2026-09 已完成向 **Next.js 全栈（React 19 + TypeScript + Tailwind v4）** 的整体重构，代码位于 `web/`，纯 TypeScript、零 Python 依赖。原 Python 文件仍保留在项目根目录未删除（见「待办」）。

## 🚀 快速开始

```bash
cd web
npm install        # 首次
npm run dev        # 开发模式，http://localhost:3000
# 或
npm run build && npm run start   # 生产模式
```

- **无需登录**，打开即用（单用户模式）
- 数据：直接读写根目录 `data/dermaguard.db` + `images/`（与旧版共用，历史数据完整保留）
- 密钥：读取根目录 `.env`（`DASHSCOPE_API_KEY` / `GOOGLE_API_KEY` / `DEEPSEEK_API_KEY` / `QWEN_MODEL` / `GEMINI_API_ENDPOINT`）

---

## ✅ 已完成（重构进度）

### Phase 1 — 脚手架与基础设施
- [x] Next.js 15 (App Router) + TS + Tailwind v4 脚手架，`next.config.ts` 配置原生模块外置（better-sqlite3 / sharp）
- [x] 路径解析 `lib/paths.ts`（LUMINA_ROOT 指向项目根，兼容相对/绝对图片路径）
- [x] 环境变量 `lib/env.ts`（优先 `web/.env.local`，回退根目录 `.env`）

### Phase 2 — 数据层（`lib/db.ts`）
- [x] better-sqlite3 移植 `database.py` 全部逻辑，同库同表（logs / user_archives / user_archive_events 等）
- [x] 日志 upsert、AI 部分更新（保留已有睡眠/照片）、diet_tags 解析
- [x] 用户档案读写与合并去重逻辑
- [x] 收件箱健康数据同步（`api/sync-inbox`，iCloud `DermaGuard/inbox` → 入库 → 归档 `data/processed/`，已端到端验证）

### Phase 3 — AI 层（`lib/ai/`）
- [x] 三家 Provider 调用（Qwen/DashScope、Gemini 含代理支持、DeepSeek），fetch + AbortController 超时
- [x] 照片分析 `extractSkinMetrics`、左右脸检测 `detectFaceSide`（提示词逐字移植）
- [x] Quick Log 对话 `[LOG_DATA]` 协议（信息齐全自动入库）
- [x] 档案提炼 `extractProfileUpdate`（每轮对话后自动更新跨会话记忆）
- [x] 模型目录 `lib/ai/models.ts`（Qwen 3 / Gemini 2 / DeepSeek 2），侧边栏可切换，localStorage 持久化

### Phase 4 — 页面 UI（Apple 风格主题）
- [x] 登录页（后被移除，见 Phase 6）
- [x] **首页**：照片拖拽/点击上传（HEIC 前端 heic2any 转 JPEG）+ AI 分析结果卡片 + Quick Log 聊天（markdown 渲染、保存确认、重新开始）+ Tips
- [x] **时间线**：Grid / Timeline（横向滚动）/ Compare（前后对比 + 变化摘要）三视图，时间范围筛选
- [x] **档案页**：latest_state、follow-up、8 类芯片区（颜色与旧版一致）、档案事件流
- [x] 侧边栏：导航 + 模型选择器（Free/Paid、Multimodal 徽章）+ Pro Tip

### Phase 5 — 图片服务
- [x] `/api/images` 带路径穿越防护；遗留 HEIC 尝试服务端转换，失败给占位图

### Phase 6 — 移除账号体系（2026-09-15）
- [x] 删除登录/注册页、`lib/auth.ts`、`/api/auth/*`
- [x] 单用户模式：所有读写固定主用户 ID（`db.getPrimaryUserId()`，即原 user_id=1），历史数据零损失

---

## 🧪 验证状态

| 功能 | 状态 |
|---|---|
| 登录移除后页面免登录访问 | ✅ 已验证 |
| 历史日志/照片/档案读取 | ✅ 已验证（4 条日志、17 张照片、档案完整） |
| 图片服务 + 路径穿越防护 | ✅ 已验证 |
| DeepSeek 对话链路（含 `[LOG_DATA]` 协议） | ✅ 已验证（真实 API 调用成功） |
| iCloud 收件箱同步 | ✅ 已验证（含归档） |
| **照片视觉分析（capture）** | ⚠️ 代码已就绪，**未真机验证** —— 被 API key 问题挡住（见下） |

## ⚠️ 已知问题（恢复开发时先看这里）

1. **`GOOGLE_API_KEY` 已失效**（`API key not valid`）；DashScope 已于 2026-09-17 恢复可用；DeepSeek ✅ 正常。**多模态照片分析链路（qwen-vl 模型 + analyze_photo）尚未真机验证**
2. 旧库中 1 个 HEIC 文件（2026-01-19）在时间线显示占位图（libvips 预编译版不能解码 H.265 HEIC），不影响其他功能
3. build 时有一个无害警告：检测到多个 lockfile（上级目录 `AI agnets/package-lock.json`），可通过设置 `outputFileTracingRoot` 消除

## 📋 待办 / 下一步建议

- [ ] **真机验证多模态照片分析**（qwen-vl-max-latest / qwen3-vl-plus + analyze_photo 工具，DashScope key 已可用）
- [ ] 换新 Gemini key（可选，当前 DeepSeek + Qwen 已覆盖文本与视觉）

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
