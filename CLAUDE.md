# DermaGuard AI - Claude Code 项目说明

## 项目概述

DermaGuard AI 是一个全面的护肤 AI 助手，支持：
- 多模型 AI 分析 (Gemini / Claude / GPT-4V)
- 皮肤状态深度分析 (6 维度)
- 护肤流程管理
- 产品成分分析
- CLI + REST API + Streamlit UI

## 快速开始

```bash
# 安装
pip install -e .

# 配置 API 密钥
cp .env.example .env
# 编辑 .env 添加 GOOGLE_API_KEY

# 运行
dermaguard analyze path/to/face.jpg
dermaguard chat
dermaguard serve
```

## 项目结构

```
dermaguard/
├── core/           # Agent, Config, Exceptions
├── models/         # AI 模型抽象 (gemini.py, claude.py, openai.py)
├── skills/         # 插件式技能 (skin_analysis, routine_manager, ingredient_analyzer)
├── storage/        # 数据层 (models.py, sqlite.py)
├── utils/          # 工具函数
└── interfaces/     # CLI (cli.py), API (api.py)
```

## 开发指南

### 添加新技能

1. 在 `dermaguard/skills/` 创建文件
2. 使用 `@register_skill` 装饰器注册
3. 实现 `execute()` 方法
4. 在 `skills/base.py` 的 `auto_discover_skills()` 添加导入

### 添加新模型

1. 在 `dermaguard/models/` 创建文件
2. 继承 `ModelProvider` 基类
3. 实现 `generate()` 和 `generate_structured()` 方法
4. 在 `models/base.py` 的 `get_provider()` 添加分支

## 常用命令

```bash
# 分析皮肤
dermaguard analyze face.jpg --model gemini --save

# 对话模式
dermaguard chat --model claude

# 查看日志
dermaguard logs --days 30

# 护肤流程建议
dermaguard routine suggest morning --concerns "acne,oily"

# 成分分析
dermaguard ingredients --text "Water, Glycerin, Niacinamide..."

# 启动 API
dermaguard serve --port 8000
```

## 技术栈

- Python 3.10+
- Pydantic v2 (数据验证)
- Typer + Rich (CLI)
- FastAPI + Uvicorn (API)
- SQLite (数据存储)
- Pillow + pillow-heif (图像处理)
