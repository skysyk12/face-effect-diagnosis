# 前端架构现状存档（供后续重构使用）

> 快照日期：2026-09-28。基于对 `web/src` 的逐文件扫描，行数为当日真实值。
> 用途：重构前先读这份文档建立全貌。不包含任何"要改成什么"的执行计划，只记录"现在是什么、为什么"。
> 配套阅读：`web/README.md`（项目整体进度）、根目录 `CLAUDE.md`（红线与命令）。

---

## 1. 技术栈与总量

| 项 | 值 |
|---|---|
| 框架 | Next.js 15.5 App Router + React 19.1 + TypeScript strict |
| 样式 | Tailwind v4 + `globals.css` 内 `--lumina-*` CSS 变量令牌 |
| 图表 | recharts 3（React 19 兼容已验证） |
| 其他前端依赖 | react-markdown（AI 回复）、heic2any + exifr（前端照片处理） |
| **没有的东西** | 组件库、表单库、全局状态库、请求库（fetch 裸用）——全部手写 |
| 前端代码量 | ~4069 行（app + features + components，不含 lib 服务端） |
| 渲染模式 | **所有页面均为 client 组件**（features 全部 `"use client"`），未使用 RSC 数据获取 |

## 2. 路由与页面地图

```
/            → app/page.tsx            → features/chat/ChatPage      （首页 = Agent 对话）
/timeline    → (app)/timeline/         → features/timeline/TimelineGallery
/insights    → (app)/insights/         → features/insights/InsightsView
/products    → (app)/products/         → features/products/ProductsView
/routine     → (app)/routine/          → features/routine/RoutineView
/profile     → (app)/profile/          → features/profile/ProfileView
```

- `app/(app)/layout.tsx`（13 行）：侧栏布局，壳内所有页面共享 `components/ui/Sidebar`
- 页面文件都是 ~9 行薄壳，**逻辑全部住在 features/**
- `app/globals.css`（194 行）：Tailwind 入口 + 全部设计令牌 + 少量全局样式

## 3. 完整文件清单（前端相关，按域）

### 3.1 Chat（首页）

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/chat/ChatPage.tsx` | 267 | 总编排：9 个 useState（activeId/messages/sending/error/pendingPhotos/uploading/syncNotes/sessionsOpen/conversations）。内含：会话列表加载与自动打开最近会话、发送回合（乐观 user 气泡 `id:-Date.now()` → sendMessage → 全量重拉 getConversation → invalidate 各缓存键）、照片拖入上传（先 convertHeicIfNeeded 再 uploadPhotos）、挂载时 best-effort syncInbox、移动端会话下拉 |
| `features/chat/MessageList.tsx` | 251 | 消息流渲染：按 role 分支（user/assistant/tool）、工具活动条、内联数据卡片（writtenData）、错误条、发送中指示。照片经 `/api/images?id=` 显示 |
| `features/chat/Composer.tsx` | 128 | 输入框 + 照片拖拽/粘贴/文件选择 + 待发照片缩略条（可移除） |
| `features/chat/SessionList.tsx` | 77 | 会话项列表（标题+时间+删除）。**被 ChatPage 渲染两次**：桌面左列（`hidden md:flex`）+ 移动端下拉，两处重复绑定相同回调 |

### 3.2 Timeline

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/timeline/TimelineGallery.tsx` | **361（前端最大文件）** | 日志+照片合并平铺：数据获取（getLogs）、时间范围切换、按日期分组渲染、照片网格、HEIC 占位图处理、日志编辑/删除 |

### 3.3 Insights（只读数据视图）

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/insights/InsightsView.tsx` | 149 | 页面骨架：4 统计卡 + 时间范围切换（7/30/90/365 天）+ 子图编排 |
| `features/insights/TrendCharts.tsx` | 184 | recharts 趋势图：双线图 / 睡眠面积图 / 泛红分布 / 3 点移动均线 |
| `features/insights/CorrelationCharts.tsx` | 202 | 散点图（睡眠-泛红/痘痘，含 Pearson r 判读文案）+ 饮食触发因素横向条形图 |
| `features/insights/CalendarHeatmap.tsx` | 98 | 28 天日历热力图（打卡/严重度着色） |

所有计算在**服务端** `/api/insights` 完成，前端纯渲染——重构时 Insights 域基本只是视觉层。

### 3.4 Products

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/products/ProductsView.tsx` | 238 | 统计卡 + 筛选（状态/类别/搜索）+ CRUD 编排，mutation 后手动 invalidate 六处 |
| `features/products/ProductFormDialog.tsx` | 155 | 手写表单弹窗（新建/编辑共用）：受控字段 + 手写校验，类别选项来自 `lib/constants.ts` |

### 3.5 Routine

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/routine/RoutineView.tsx` | 90 | 页面骨架：早安/晚安两栏 + streak 卡 |
| `features/routine/RoutineEditor.tsx` | 264 | 步骤编辑器：↑↓ 重排（swapRoutineSteps）、产品选择或自由文本切换、增删 |
| `features/routine/AiSuggestions.tsx` | 202 | AI 建议表单（档案/产品预填）→ getRoutineSuggestions → react-markdown 渲染 |

### 3.6 Profile

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `features/profile/ProfileView.tsx` | 134 | 档案表单（肤质/困扰/过敏等），读取 getArchive，保存 update_profile 由 Agent 工具路径或表单直连 |

### 3.7 共享 UI

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `components/ui/Sidebar.tsx` | 70 | 品牌区 + 6 项导航（emoji 图标 + Link + pathname 高亮）+ ModelSelector + 底部小提示。桌面常驻，无移动端抽屉 |
| `components/ui/ModelSelector.tsx` | 86 | provider/model 下拉，写入 ModelProvider context |
| `components/ui/ModelProvider.tsx` | 63 | **全项目唯一全局状态**：模型选择 context + localStorage 持久化 + 默认值来自 `/api/models` |

### 3.8 数据访问层

| 文件 | 行数 | 职责与要点 |
|---|---|---|
| `lib/api/client.ts` | 199 | 类型化 API 客户端 = **前端唯一网络出口**。`request<T>` 统一错误提取（`{error}` body → Error），`postJson` 封装。21 个方法按域分组：conversations 5 / photos 1 / 数据视图 5 / insights 1 / products 4 / routine 6 |
| `lib/api/hooks.ts` | 120 | **自研** useQuery/useMutation：模块级 `Map` 缓存 + `listeners` 订阅。`invalidate(key)` 删缓存并触发所有挂载实例重拉；`invalidate()` 无参 = 全清。无去重、无 stale-while-revalidate、无自动重试 |
| `src/types.ts` | — | 前后端共享行类型（LogRow/ProductRow/RoutineStepRow 等） |
| `lib/heic.ts` | — | heic2any 包装：上传前 HEIC→JPEG |

## 4. 数据流契约（重构不能破坏的行为）

### 4.1 聊天回合（核心链路）

```
用户输入(含照片ids) → 乐观插入 user 气泡（临时负数 id）
  → POST /api/conversations/:id/messages（provider/model 随请求传）
  → 服务端 Agent loop（max 8 轮，11 工具）
  → 成功后 getConversation 全量重拉消息（替换本地数组，非增量）
  → invalidate("logs") + invalidate("archive") + invalidate(`insights:${days}`)×4 + refreshConversations
```

注意点：**失败无回滚**——乐观气泡留在原地，仅显示错误条。发送期间 Composer 禁用。

### 4.2 缓存失效键（硬编码字符串，全局耦合点）

| 键 | 格式 | invalidate 调用处 |
|---|---|---|
| `logs` | 字符串 | ChatPage（发送后）×1、TimelineGallery 内部 |
| `archive` | 字符串 | ChatPage ×1 |
| `insights:{days}` | 模板串 | ChatPage（7/30/90/365 四个） |
| `products` | 字符串 | ProductsView ×6 |
| `routine` | 字符串 | RoutineEditor ×1 |

### 4.3 照片流

```
拖入/粘贴/选择 → convertHeicIfNeeded（前端转 JPEG）→ POST /api/photos（FormData）
  → 返回 {photos, errors} → pendingPhotos 暂存（可移除）→ 随下一次 sendMessage 发 photoIds
  → 渲染时经 /api/images?id= 取文件（服务端有路径穿越防护）
```

### 4.4 挂载期副作用（ChatPage）

1. `listConversations` → 自动打开最近会话
2. `syncInbox`（iCloud 睡眠数据）→ 有结果则显示可关闭的通知条；失败静默

## 5. 样式体系

### 5.1 设计令牌（globals.css `:root`，全部现有令牌）

| 组 | 令牌 |
|---|---|
| 底色/文字 | `--lumina-bg` `--lumina-surface` `--lumina-text` `--lumina-text-secondary` `--lumina-text-tertiary` `--lumina-border` |
| 主色 | `--lumina-blue`（#0071e3）`--lumina-blue-hover` `--lumina-blue-soft` |
| 语义色 | `--lumina-red/-soft/-soft-chip` `--lumina-green/-soft` `--lumina-purple` `--lumina-orange` `--lumina-tip-bg` |
| 照片分类 chip | `--lumina-chip-{orange,red,magenta,danger,blue,green,purple,teal}` |

**无暗色模式**。视觉风格：类 Apple 官网（圆角卡片、毛玻璃侧栏、系统蓝主色）。

### 5.2 约定

- 组件内不写 hex（Phase 5 已清理），一律 `var(--lumina-*)`
- 无 `tailwind.config`（v4 CSS-first），断点用 Tailwind 默认（`md:` 是唯一的移动/桌面分界）
- 布局骨架：`h-screen` 侧栏 + 右侧 `h-full min-h-0 flex` 列式，聊天页内部再分三列

## 6. 已定的后续开发方案（会影响前端，重构时先看）

`~/.claude/plans/zippy-giggling-rabin.md`（2026-09-18 定稿，未开工）：Phase 8 流式体验（**SSE + 富卡片 + 自动会话标题**——直接改 Chat 前端）→ 9 长期记忆（memories 表 v5 + save_memory 工具）→ 10 深度分析（compare_photos 双图对比 + AI 周报）→ 11 交互升级（火山 ASR 语音 + 提醒）。前端重构与 Phase 8 有重叠面，动工前先决定先后顺序。

## 7. 观察到的技术债（仅记录，供重构时参考排序）

1. **ChatPage 状态过载**：9 个 useState + 乐观更新 + 上传 + 同步全在一个组件，无自定义 hook 抽象
2. **自研数据层天花板**：见 §3.8——单用户 5 读端点下工作良好，但每次失效即删缓存全量重拉，无高级编排
3. **UI 原语重复**：Dialog（ProductFormDialog 手写）、确认弹窗、按钮样式在多个 features 重复手写
4. **表单三处手写校验**：ProductFormDialog / ProfileView / RoutineEditor 各自实现
5. **SessionList 双实例**（§3.1）
6. **TimelineGallery 361 行单文件**未拆分
7. **错误兜底模式重复**：`e instanceof Error ? e.message : "中文兜底"` 在前端出现 ≥6 次
8. **invalidate 键为散落字符串**（§4.2），无集中 key 工厂
9. 全 client 渲染未用 RSC（读页面 insights/products/routine 本可服务端取数）——性能上单用户无感，属架构洁癖项

## 8. 重构红线与环境提醒（来自 CLAUDE.md，长期有效）

- 验证 UI **绝不截图读图**（glm-5.3 纯文本输入，读图即 API Error 400 断会话）——用 Playwright DOM innerText / HTTP 状态码
- 项目路径含 `&` 和空格，**shell 命令一律引号包裹**
- `next build` 前先 `pkill -f "next dev"`（共写 `.next` 会报 vendor-chunks ENOENT）
- `lib/db/migrations.ts` v1-v4 幂等勿删；`data/dermaguard.db.bak` 是迁移前备份
- Playwright 位置：`/usr/local/lib/node_modules/playwright`（CJS），chromium 需手动指定 executablePath
- 会话 1、2 是验证期测试对话，可经 UI 删除
