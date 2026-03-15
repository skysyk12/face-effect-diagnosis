# DermaGuard 护肤流程管理

管理早晚护肤流程，获取个性化建议。

## CLI 命令

```bash
# 查看所有流程
dermaguard routine list

# 获取推荐流程
dermaguard routine suggest morning
dermaguard routine suggest evening --concerns "acne,redness"
```

## API 端点

```bash
# 获取流程列表
curl http://localhost:8000/api/v1/routines

# 获取推荐
curl -X POST http://localhost:8000/api/v1/routines/suggest \
  -H "Content-Type: application/json" \
  -d '{"routine_type": "evening", "skin_concerns": ["acne", "dryness"]}'

# 创建流程
curl -X POST http://localhost:8000/api/v1/routines \
  -H "Content-Type: application/json" \
  -d '{
    "name": "My Morning Routine",
    "steps": [
      {"order": 1, "product_name": "Gentle Cleanser", "category": "cleanser"},
      {"order": 2, "product_name": "Vitamin C Serum", "category": "serum"},
      {"order": 3, "product_name": "Moisturizer", "category": "moisturizer"},
      {"order": 4, "product_name": "SPF 50", "category": "sunscreen"}
    ]
  }'
```

## Python SDK

```python
from dermaguard.core.agent import create_agent

agent = create_agent()

# 获取推荐
result = agent.suggest_routine(
    routine_type="morning",
    skin_concerns=["acne", "oily"]
)
print(result.data["suggested_routine"])

# 创建流程
result = agent.execute_skill(
    "routine_manager",
    action="create",
    routine_name="My Evening Routine",
    steps=[
        {"product_name": "Oil Cleanser", "category": "cleanser"},
        {"product_name": "Foam Cleanser", "category": "cleanser"},
        {"product_name": "Retinol", "category": "treatment"},
    ]
)
```

## 推荐步骤顺序

### 早间流程
1. Cleanser (洁面)
2. Toner (化妆水)
3. Serum (精华)
4. Eye Cream (眼霜)
5. Moisturizer (保湿)
6. Sunscreen (防晒) ☀️

### 晚间流程
1. Oil Cleanser (卸妆油)
2. Foam Cleanser (洁面)
3. Toner (化妆水)
4. Treatment (精华/治疗)
5. Serum (精华)
6. Eye Cream (眼霜)
7. Moisturizer (保湿)
8. Mask (面膜) - 每周 1-2 次

## 产品类别

- `cleanser` - 洁面产品
- `toner` - 化妆水/爽肤水
- `serum` - 精华液
- `moisturizer` - 保湿霜
- `sunscreen` - 防晒霜
- `treatment` - 治疗产品 (视黄醇、水杨酸等)
- `mask` - 面膜
- `eye_cream` - 眼霜
- `other` - 其他
