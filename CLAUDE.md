# Lumina（面部效果诊断）— Claude Code 项目说明

## 项目现状（2026-10-01）

**当前主体是 `web/` 下的 Next.js 全栈应用**（React 19 + TypeScript strict + Tailwind v4 + better-sqlite3 + sharp + recharts）。AI-Native 重构（tool-calling Agent 运行时）+ **前端彻底重构 8 阶段（2026-09-30 全部完成 ✅）**：新潮 AI 风设计系统（渐变/玻璃拟态/暗色跟随系统）、IA 6 页收敛为 4 页、手写 UI 原语层。

- **详细进度与验证记录**: `web/README.md`（含前端重构章节）
- **前端重构方案**: `~/.claude/plans/velvet-finding-deer.md`（8 阶段，含红线清单）；旧架构快照 `web/FRONTEND-ARCHITECTURE.md`
- **历史方案存档**: `~/.claude/plans/immutable-juggling-hammock.md`（AI-Native 6 Phase）、`~/.claude/plans/fancy-gliding-sunrise.md`（Phase 7）
- **下一阶段**: Phase 8-11（SSE 流式/长期记忆/深度分析/语音），方案 `~/.claude/plans/zippy-giggling-rabin.md`，用户已确认方向

根目录的 Python/Streamlit 旧版代码已全部删除（git 历史可找回）。

## 常用命令

```bash
cd web
npm install        # 首次
npm run dev        # 开发模式 http://localhost:3000
npm run build      # 生产构建（⚠️ 先停掉 dev server，共写 .next 会报错）
npx tsc --noEmit   # 类型检查
```

## 架构速览

```
web/src/
├── app/(app)/            # 4 页：/ = 对话，/insights（趋势/相关性/日历/照片 tab），
│                         # /routine（早安/晚安/产品库/AI 建议 tab），/profile = 我的
│                         # /timeline、/products 为重定向（?tab=photos / ?tab=products）
├── app/api/              # conversations / photos / images / logs / insights / products / routine
│                         # (+ steps/completions/suggestions) / archive / models / sync-inbox
├── lib/agent/            # ★ Agent 运行时：loop.ts（max 8 轮）+ context.ts + 11 个工具
│   └── tools/            # query_logs / get_log_stats / get_today_context / save_log /
│                         # list_photos / analyze_photo / get_profile / update_profile /
│                         # list_products / get_routine / complete_routine
├── lib/ai/               # providers.ts（类型化 callProvider/chatText）+ adapters/（DeepSeek/Qwen/Gemini）
├── lib/db/               # index.ts + migrations.ts（v1-v4 幂等勿删）+ conversations.ts
│                         # + products.ts + routine.ts + insights.ts
├── lib/api/              # 前端类型化 client + useQuery/useMutation + keys.ts（缓存键工厂）
├── lib/chartTokens.ts    # recharts 色板令牌（var(--chart-N)，明暗自动切换）
├── lib/constants.ts      # 产品类别 / 流程类型共享常量（中文规范值）
├── features/             # chat（含 hooks/）/ insights（含 photos/）/ routine（含 products/）/ profile
└── components/ui/        # 手写原语层：button/card/input/chip/tabs/dialog/page-header/stat-card/
                          # empty-state/error-banner/spinner/app-nav + ModelSelector/ModelProvider
```

## 数据与环境

- 数据库: 根目录 `data/dermaguard.db`（迁移前备份 `data/dermaguard.db.bak`）；照片: 根目录 `images/`
- 密钥: 根目录 `.env`（`DEEPSEEK_API_KEY` ✅、`DASHSCOPE_API_KEY` ✅ 2026-09-17 恢复；`GOOGLE_API_KEY` 失效）
- 单用户模式，无登录；默认模型 deepseek-chat（唯一稳定支持 function calling 的 provider）

## 重要注意事项

1. **验证 UI 时绝不截图读图**：glm-5.3 只支持文本输入，读图会 `API Error 400` 直接断会话。用 Playwright 取 DOM innerText / HTTP 状态码 / DOM 指标代替（Playwright 在 `/usr/local/lib/node_modules/playwright`，CJS；chromium 可执行文件在 `~/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/...`，需手动指定 executablePath）
2. **项目路径含 `&` 和空格**：shell 命令中必须用引号包住路径
3. **跑 `next build` 前先停 dev server**（pkill -f "next dev"）
4. 会话 1、2 是验证期测试对话，可经 UI 删除
5. Shell 路径引号规则同样适用于 sqlite3 操作 `data/dermaguard.db`
