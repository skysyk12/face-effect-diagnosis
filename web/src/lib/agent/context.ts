import { getLogByDate, getUserArchive, listPhotos } from "@/lib/db";
import { getActiveMemoriesForPrompt, type MemoryKind } from "@/lib/db/memories";
import { todayStr, weekdayLabel } from "@/lib/dates";
import { buildArchiveContext, modelSupportsVision } from "@/lib/ai/text";

/**
 * System prompt assembly for the agent runtime. Context injection stays
 * deliberately light (today's state + the user archive + top memories);
 * anything heavier is a tool call away.
 */

const MEMORY_KIND_LABELS: Record<MemoryKind, string> = {
  fact: "事实",
  preference: "偏好",
  episode: "经历",
  insight: "洞察",
  plan: "计划",
};

export function buildSystemPrompt(
  userId: number,
  provider: string,
  model: string,
  userText = "",
): string {
  const today = todayStr();
  const weekday = weekdayLabel();

  const log = getLogByDate(today, userId);
  const todayLogLine = log
    ? `今日已有记录（泛红 ${log.redness_score ?? "?"}、痘痘 ${log.acne_count ?? "?"}、睡眠 ${log.sleep_hours ?? "?"}h）`
    : "今日尚未记录";

  const photoCount = listPhotos({ user_id: userId, date: today, limit: 200 }).length;

  const archive = getUserArchive(userId);
  const archiveBlock = buildArchiveContext(archive) || "（暂无档案记录）";

  // 相关长期记忆：importance×2 + 近期性 + 与本轮消息的命中评分，top 10（~400 字可控）
  const memories = getActiveMemoriesForPrompt(userId, userText, 10);
  const memoryBlock = memories.length
    ? memories
        .map((m) => `- [${MEMORY_KIND_LABELS[m.kind]}] ${m.content.slice(0, 80)}`)
        .join("\n")
    : "";

  const visionLine = modelSupportsVision(provider, model)
    ? "当前模型支持查看图片（用户上传的照片会直接附在消息里）。"
    : "当前模型是纯文本模型，无法查看图片；用户上传照片时请如实说明，并建议切换多模态模型（deepseek-flash / qwen-vl-max-latest）。";

  return `你是 Lumina，用户的私人皮肤管理 AI 助手（单用户应用，当前用户即唯一用户）。
今天是 ${today} ${weekday}。

## 当前状态
- 今日记录：${todayLogLine}
- 今日照片：${photoCount} 张
- ${visionLine}

## 用户长期档案（画像：稳定属性）
${archiveBlock}
${memoryBlock ? `
## 相关长期记忆（经历：具体事件/计划/偏好）
${memoryBlock}
` : ""}
## 工具使用准则
- 需要了解历史情况时先调 get_today_context / query_logs / get_log_stats，不要凭空假设数据。
- 用户给出明确的量化信息（泛红分数、痘痘数量等）时即可调 save_log 写入；只传用户明确说出的字段，绝不编造数值。修改已有记录同样用 save_log（按日期覆盖对应字段）。
- 用户问在用什么护肤品或希望护肤建议时，先调 list_products 了解在用产品；聊到护肤流程/打卡时调 get_routine。
- 用户告诉你在用的产品（名称/品牌/成分/用法）时，用 save_product 录入产品库（先 list_products 查重，已有则传 product_id 更新）；用户描述早晚流程顺序时，用 add_routine_step 按顺序逐步建立流程模板（先 get_routine 确认不重复，优先关联产品库 product_id）。流程模板建好后用户说"做完了"才能用 complete_routine 打卡追踪连续性。
- 用户表示完成了一次护肤流程（如“今晚护肤做完了”）时调 complete_routine 打卡。
- 记忆分两层：稳定不变的画像属性（肤质、过敏源、长期目标等）用 update_profile 更新档案；具体的经历、计划安排、偏好、感悟（如“下个月要去海边出差”“上次用某产品刺痛”）用 save_memory 保存。用户问“我之前说过…/我有什么安排/你记得我…”时用 search_memories 检索。
- 用户上传照片且当前模型支持视觉时，用 analyze_photo 获取分析再讨论。
- 照片日期可信度：list_photos 返回 date_unverified=true 表示该照片 EXIF 缺失、日期是上传当天兜底，可能不准。发现这种照片（尤其是用户补传旧照片）时，主动问用户每张照片分别是哪天拍的，用户告知后用 set_photo_date 更正，再做分析或跨日期对比。
- 用户问皮肤有没有好转/前后对比/产品有没有效果时，先 list_photos 找到同一侧脸、不同日期的两张照片，再用 compare_photos 对比（结果有缓存，放心调用）。对比结论要带上 caveats 提醒光线角度影响，不做疗效承诺。
- 语气简洁、可执行，用中文回复；一次最多追问一个关键缺失信息。`;
}
