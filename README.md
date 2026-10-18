# Lumina（面部效果诊断）

> AI 驱动的护肤记录与面部效果追踪助手 —— 用自然语言记录，让 AI 帮你读懂皮肤的变化趋势。

Lumina 是一个 AI-Native 的护肤管理应用。它不是"填表式"的记录工具，而是一个可以对话的助手：你可以直接说"今天泛红有点重，睡眠 6 小时"，AI 会调用结构化工具把它写进数据库；你也可以问"我这一个月泛红是变好还是变差了"，AI 会自己查数据、看照片、给出结论。

## 📸 界面一览

> 以下截图来自隔离的演示数据（非真实用户数据）。

| AI 对话 | 洞察 |
| :---: | :---: |
| ![AI 对话](docs/screenshots/chat.png) | ![洞察](docs/screenshots/insights.png) |

| 护肤流程 | 我的 |
| :---: | :---: |
| ![护肤流程](docs/screenshots/routine.png) | ![我的](docs/screenshots/profile.png) |

## ✨ 功能

- **💬 AI 对话（核心入口）**：基于 tool-calling 的 Agent 运行时，可直接读写日志、照片、档案与统计数据；支持流式输出与富数据卡片。
- **📈 洞察**：趋势图 / 相关性分析 / 28 天日历热力图 / 照片前后对比 + AI 周报，全部由服务端基于真实数据计算。
- **📷 照片随访**：支持 HEIC 自动转 JPEG、EXIF 拍摄日期识别、同部位双图对比（含"可比性"硬校验）。
- **🧴 护肤流程**：早安 / 晚安步骤编辑器、产品库管理、每日打卡与连续天数、AI 个性化建议。
- **👤 我的**：肤质档案（过敏源 / 目标）、长期记忆（AI 自动提取 + 手动管理）、模型设置。

## 🛠 技术栈

- **框架**：Next.js 15（App Router）+ React 19 + TypeScript（strict）
- **样式 / 动效**：Tailwind CSS v4（CSS-first 三层令牌）+ motion
- **数据**：better-sqlite3（本地 SQLite，含幂等迁移）
- **图像**：sharp + heic2any + exifr
- **图表**：recharts
- **AI**：多 Provider 适配层（DeepSeek / Qwen / Gemini），统一 tool-calling 与流式接口

## 🏗 架构速览

```
web/src/
├── app/(app)/          # 4 个页面：/ 对话、/insights 洞察、/routine 护肤、/profile 我的
├── app/api/            # conversations / photos / logs / insights / products / routine / archive ...
├── lib/agent/          # ★ Agent 运行时：loop.ts + context.ts + 工具注册表
│   └── tools/          # query_logs / save_log / analyze_photo / compare_photos / save_memory ...
├── lib/ai/             # providers.ts + adapters/（各模型适配）
├── lib/db/             # 数据层 + migrations.ts（幂等迁移）
└── features/           # chat / insights / routine / profile 业务模块
```

## 🚀 快速开始

```bash
cd web
npm install
cp ../.env.example ../.env     # 填入你的模型 API Key
npm run dev                    # http://localhost:3000
```

> 生产构建前请先停掉 dev server：`npm run build`（dev 与 build 共写 `.next` 会报错）。

## 🔒 数据与隐私

本项目为**单用户本地应用**，所有数据都保存在本地，且**不纳入版本控制**：

- `data/`（SQLite 数据库、备份、会话密钥）
- `images/`（原始照片）
- `.env`（API Key）

仓库中只包含源码与 `.env.example` 占位模板，克隆后需自行配置密钥。

---

详细的开发进度、各阶段设计与验证记录见 [`web/README.md`](./web/README.md)。
