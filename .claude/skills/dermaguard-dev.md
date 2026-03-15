# DermaGuard 开发助手

帮助开发和扩展 DermaGuard AI 项目。

## 项目架构

```
dermaguard/
├── core/           # 核心层 (Agent, Config, Exceptions)
├── models/         # AI 模型抽象层 (Gemini, Claude, OpenAI)
├── skills/         # 插件式技能系统
├── storage/        # 数据持久化 (SQLite, Pydantic Models)
├── utils/          # 工具函数
└── interfaces/     # 接口层 (CLI, API, Streamlit)
```

## 创建新技能

在 `dermaguard/skills/` 目录下创建新技能：

```python
from .base import Skill, SkillContext, SkillResult, register_skill

@register_skill
class MyNewSkill(Skill):
    name = "my_skill"
    description = "Description of what this skill does"
    version = "1.0.0"

    @property
    def parameters_schema(self):
        return {
            "type": "object",
            "properties": {
                "param1": {"type": "string"},
            },
            "required": ["param1"]
        }

    def execute(self, context: SkillContext, param1: str) -> SkillResult:
        # 使用 self._model_provider 访问 AI 模型
        # 使用 self._repository 访问数据库
        return SkillResult.ok(data={"result": "..."})
```

然后在 `skills/base.py` 的 `auto_discover_skills()` 中添加导入。

## 创建新模型提供者

在 `dermaguard/models/` 目录下：

```python
from .base import ModelProvider, ModelResponse, ImageInput

class MyModelProvider(ModelProvider):
    @property
    def name(self) -> str:
        return "my_model"

    @property
    def model_id(self) -> str:
        return self._model

    def generate(self, prompt, images=None, system_instruction=None, history=None):
        # 实现 API 调用
        return ModelResponse(text="...", raw_response={})

    def generate_structured(self, prompt, schema, images=None, system_instruction=None):
        # 实现结构化输出
        pass
```

## 常用命令

```bash
# 安装开发依赖
pip install -e ".[dev]"

# 运行 CLI
python -m dermaguard.main analyze path/to/image.jpg
python -m dermaguard.main chat

# 启动 API 服务器
python -m dermaguard.main serve

# 运行测试
pytest tests/

# 代码格式化
black dermaguard/
ruff check dermaguard/
```

## 关键文件

- `core/agent.py` - Agent 主协调器
- `core/config.py` - 配置管理 (Pydantic Settings)
- `skills/base.py` - 技能注册器
- `storage/models.py` - Pydantic 数据模型
- `storage/sqlite.py` - SQLite Repository
