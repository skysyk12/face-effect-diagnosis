# Lumina 用户使用手册

> 您的专属 AI 护肤助手

---

## 目录

1. [快速开始](#快速开始)
2. [首页 - 每日记录](#首页---每日记录)
3. [时间线 - 照片追踪](#时间线---照片追踪)
4. [产品 - 护肤品管理](#产品---护肤品管理)
5. [流程 - 护肤步骤](#流程---护肤步骤)
6. [洞察 - 数据分析](#洞察---数据分析)
7. [AI 顾问 - 智能咨询](#ai-顾问---智能咨询)
8. [侧边栏功能](#侧边栏功能)
9. [常见问题](#常见问题)

---

## 快速开始

### 启动应用

```bash
cd 面部效果诊断
streamlit run app.py
```

浏览器访问：http://localhost:8501

### 界面概览

- **左侧边栏**：导航菜单、AI 模型选择、Quick Log 按钮
- **主内容区**：根据选择的页面显示不同功能

---

## 首页 - 每日记录

首页是您日常皮肤记录的核心入口。

### 快速统计卡片

| 卡片 | 说明 |
|------|------|
| **Streak** | 连续记录天数 |
| **Avg Redness** | 过去 7 天平均泛红程度 |
| **Entries** | 本周记录次数 |
| **Today's Photo** | 今日照片状态（Done/Pending）|

### 方式一：快速拍照上传

1. 点击 **Browse files** 或拖放照片到上传区域
2. 支持格式：JPG、PNG、JPEG、HEIC
3. 选择拍摄侧面：**Left Face** 或 **Right Face**
4. 点击 **✨ Analyze Now**
5. AI 自动分析：泛红程度、痘痘数量，并保存到数据库

> 提示：照片会自动读取 EXIF 信息获取拍摄日期

### 方式二：手动记录

在 **Today's Log** 区域：

| 字段 | 说明 |
|------|------|
| **Redness Level** | 泛红程度滑块（0-10）|
| **Active Acne Count** | 活跃痘痘数量 |
| **Sleep Hours** | 睡眠时长（0-12 小时）|
| **Today's Triggers** | 触发因素：Sugar、Dairy、Alcohol、Stress、Late Night、New Product |
| **Notes** | 备注信息 |

点击 **💾 Save Log** 保存。

### 方式三：AI 对话记录（Quick Log）

1. 点击侧边栏的 **💬 Open AI Chat**
2. 用自然语言描述皮肤状况，例如：
   - "今天皮肤还好，泛红大概 3 分"
   - "昨晚睡了 6 小时，吃了冰淇淋"
   - "下巴长了 2 颗新痘痘"
3. AI 会逐步询问并收集信息
4. 信息完整后自动保存到数据库

---

## 时间线 - 照片追踪

查看皮肤变化历程，需要密码解锁。

### 解锁时间线

1. 点击导航栏 **📸 Timeline**
2. 输入密码解锁
3. 解锁后侧边栏会显示 **🔒 Lock Photos** 按钮

### 时间范围选择

- Last 7 Days（近 7 天）
- Last 30 Days（近 30 天）
- Last 90 Days（近 90 天）
- All Time（全部）

### 三种视图模式

#### 1. Grid View（网格视图）
- 4 列照片网格
- 显示日期、侧面、泛红值（R:）、痘痘数（A:）

#### 2. Timeline View（时间线视图）
- 横向滚动卡片
- 按日期分组显示

#### 3. Compare View（对比视图）
- 选择两个日期进行前后对比
- 显示：
  - 间隔天数
  - 泛红变化（绿色=改善，红色=恶化）
  - 痘痘变化

---

## 产品 - 护肤品管理

管理您的护肤品库存。

### 快速统计

| 指标 | 说明 |
|------|------|
| **Total Products** | 产品总数 |
| **Active** | 正在使用的产品数 |
| **Top Category** | 最多的产品类别 |
| **This Month** | 本月新增产品 |

### 查看产品

- **筛选**：按状态（Active/Inactive）、类别筛选
- **搜索**：按产品名或品牌搜索
- **操作**：编辑、激活/停用

### 添加产品

点击 **Add Product** 标签页：

| 字段 | 必填 | 说明 |
|------|------|------|
| Product Name | ✓ | 产品名称 |
| Brand | | 品牌 |
| Category | ✓ | 类别（10 种可选）|
| Date Started | | 开始使用日期 |
| Currently Using | | 是否正在使用 |
| Price | | 价格 |
| Ingredients | | 成分表（从产品包装复制）|
| Notes | | 备注 |

### 支持的产品类别

🧼 Cleanser、💧 Toner、✨ Serum、🧴 Moisturizer、☀️ Sunscreen、💊 Treatment、🎭 Mask、👁️ Eye Cream、🧽 Exfoliant、📦 Other

---

## 流程 - 护肤步骤

创建和管理您的早晚护肤流程。

### 护肤流程编辑

#### Morning Routine（早间流程）
- 查看已添加的步骤（按顺序编号）
- 点击 **Add Step** 添加新步骤
- 可从已有产品选择或自定义输入
- 添加备注（如："等待 1 分钟后进行下一步"）

#### Evening Routine（晚间流程）
- 结构与早间流程相同

### 记录完成

点击 **✓ Log Morning Routine** 或 **✓ Log Evening Routine** 记录当日完成情况。

### AI 建议

在 **AI Suggestions** 标签页获取个性化建议：

1. 选择肤质：Normal、Dry、Oily、Combination、Sensitive
2. 选择皮肤问题（可多选）：Acne、Redness、Dryness 等
3. 输入现有产品
4. 选择预算：Budget-Friendly → Luxury
5. 点击生成 AI 建议

AI 会提供：
- 早晚流程建议
- 推荐成分
- 应避免成分
- 专业建议

### 连续记录

查看您的 Morning Streak 和 Evening Streak（连续完成天数）。

---

## 洞察 - 数据分析

可视化您的皮肤健康趋势。

### 时间范围

选择分析周期：7 天 / 30 天 / 90 天 / 全部

### 汇总统计

| 卡片 | 说明 |
|------|------|
| **Avg Redness** | 平均泛红 + 趋势（↑↓→）|
| **Avg Acne** | 平均痘痘数 + 趋势 |
| **Avg Sleep** | 平均睡眠时长 |
| **Total Entries** | 记录总数 |

### 趋势分析（Trends 标签）

1. **Skin Metrics Over Time**
   - 泛红 + 痘痘双线图
   - 粉色/薰衣草色主题

2. **Sleep Pattern**
   - 睡眠时长面积图

3. **Redness Levels**
   - 分布柱状图（Low/Medium/High）

4. **Trend Overview**
   - 移动平均趋势线

### 相关性分析（Correlations 标签）

1. **Sleep vs Redness**
   - 散点图 + 相关系数

2. **Sleep vs Acne**
   - 散点图 + 相关系数

3. **Trigger Impact**
   - 触发因素影响横向条形图
   - 颜色表示影响程度

### 活动日历（Calendar 标签）

- 近 4 周日历热力图
- 颜色说明：
  - 渐变色 = 已记录
  - 浅粉色 = 未记录
  - 灰色 = 未来日期

---

## AI 顾问 - 智能咨询

全面的 AI 护肤咨询服务。

### 快捷入口

| 按钮 | 功能 |
|------|------|
| 📸 Analyze Photo | 照片分析 |
| 💬 Ask Question | 提问咨询 |
| 📋 Get Report | 生成报告 |
| 🧴 Product Advice | 产品建议 |

### 模式 1：护肤对话

- 与 AI 自由对话
- 快速提问按钮：
  - "What causes skin redness?"
  - "Best ingredients for acne?"
  - "How to build a routine?"
- AI 会参考您最近 7 天的记录提供个性化建议

### 模式 2：照片分析

1. 上传皮肤照片
2. 点击 **✨ Analyze**
3. 获取分析结果：
   - 泛红评分 /10
   - 痘痘数量
   - 皮肤健康评分 /10
   - AI 总结
   - 改善建议

### 模式 3：皮肤健康报告

1. 选择时间周期（7/30/90 天）
2. 点击 **Generate Report**
3. 报告内容：
   - 整体评估
   - 关键观察
   - 进展分析
   - 改善建议
   - 重点关注领域

### 模式 4：产品建议

#### 成分分析
- 粘贴产品成分表
- AI 分析：活性成分、潜在刺激物、适合肤质、兼容性

#### 产品评测
- 输入产品名称
- AI 提供：功效、成分、适用人群、使用方法、优缺点

#### 流程检查
- 输入早晚护肤步骤
- AI 检查：顺序正确性、成分冲突、缺失步骤、改进建议

---

## 侧边栏功能

### AI 模型选择

支持的模型：

**Gemini (Google)**
| 模型 | 特点 | 费用 |
|------|------|------|
| Gemini 2.5 Flash | 快速、多模态 | 🆓 免费 |
| Gemini 2.5 Flash-Lite | 最快、高吞吐 | 🆓 免费 |
| Gemini 2.5 Pro | 最强推理能力 | 🆓 免费 |
| Gemini 2.0 Flash | 传统版本 | 🆓 免费 |
| Gemini 3 Flash | 预览版 | 💰 付费 |
| Gemini 3 Pro | 最佳推理编码 | 💰 付费 |

**DeepSeek**
| 模型 | 特点 | 费用 |
|------|------|------|
| DeepSeek V3 Chat | 通用对话 | 💰 付费 |
| DeepSeek R1 Reasoner | 高级推理 | 💰 付费 |

> 图标说明：🆓 免费 | 💰 付费 | 🖼️ 多模态 | 📝 纯文本

### Quick Log

点击 **💬 Open AI Chat** 进入 AI 对话记录模式。

### 锁定照片

解锁时间线后，可点击 **🔒 Lock Photos** 重新锁定。

---

## 常见问题

### Q: 照片保存在哪里？
A: 保存在项目目录下的 `images/` 文件夹，文件名格式为 `日期_侧面_原文件名`。

### Q: 数据存储在哪里？
A: SQLite 数据库，位于 `data/dermaguard.db`。

### Q: 如何修改时间线密码？
A: 在 `app.py` 中修改 `PASSWORD_HASH` 或设置环境变量 `LUMINA_PASSWORD_HASH`。

### Q: AI 分析需要网络吗？
A: 是的，AI 功能需要调用 Gemini 或 DeepSeek API，请确保网络连接正常。

### Q: 如何配置 API 密钥？
A: 在 `.env` 文件中设置：
```
GOOGLE_API_KEY=your_gemini_api_key
DEEPSEEK_API_KEY=your_deepseek_api_key
```

### Q: Safari 浏览器显示异常怎么办？
A: 建议使用 Chrome 浏览器以获得最佳体验。

---

## 技术支持

如有问题，请检查：
1. Python 环境是否正确激活
2. 依赖包是否安装完整
3. API 密钥是否配置正确
4. 网络连接是否正常

---

**Lumina** - Your Skin, Elevated ✨
