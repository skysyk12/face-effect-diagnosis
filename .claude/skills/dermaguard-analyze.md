# DermaGuard 皮肤分析技能

使用 AI 进行面部皮肤深度分析。

## 使用方式

### CLI 分析

```bash
# 基础分析
dermaguard analyze path/to/face.jpg

# 带推荐
dermaguard analyze path/to/face.jpg --recommendations

# 使用特定模型
dermaguard analyze path/to/face.jpg --model claude

# 保存到日志
dermaguard analyze path/to/face.jpg --save

# JSON 输出
dermaguard analyze path/to/face.jpg --json
```

### API 分析

```bash
# 上传图片分析
curl -X POST http://localhost:8000/api/v1/analyze \
  -F "image=@face.jpg" \
  -F "include_recommendations=true"
```

### Python SDK

```python
from dermaguard.core.agent import create_agent

agent = create_agent(model="gemini")

# 快速分析
condition = agent.analyze_skin("path/to/face.jpg")
print(f"Redness: {condition.redness_score}")
print(f"Acne: {condition.acne_count}")

# 完整分析
result = agent.execute_skill(
    "skin_analysis",
    image_path="path/to/face.jpg",
    include_recommendations=True
)
print(result.data["summary"])
```

## 分析维度

| 维度 | 范围 | 说明 |
|------|------|------|
| redness_score | 0-10 | 泛红/炎症程度 |
| acne_count | 0+ | 活跃痘痘数量 |
| pore_visibility | 0-10 | 毛孔可见度 |
| texture_score | 0-10 | 皮肤纹理质量 (10=光滑) |
| pigmentation_score | 0-10 | 色素沉着/斑点 |
| hydration_estimate | 0-10 | 水分估计 (10=水润) |

## 输出示例

```json
{
  "condition": {
    "redness_score": 4,
    "acne_count": 3,
    "pore_visibility": 5,
    "texture_score": 7,
    "pigmentation_score": 2,
    "hydration_estimate": 6
  },
  "summary": "皮肤整体状态良好，下巴区域有轻微炎症...",
  "areas_of_concern": ["jawline", "forehead"],
  "model_used": "gemini-2.5-flash"
}
```

## 支持的图片格式

- JPEG (.jpg, .jpeg)
- PNG (.png)
- HEIC/HEIF (.heic, .heif) - iPhone 原生格式
- WebP (.webp)

图片会自动调整至 1024x1024 以优化 API 调用。
