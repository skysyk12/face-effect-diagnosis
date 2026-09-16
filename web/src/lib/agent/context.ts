import { getLogByDate, getUserArchive, listPhotos } from "@/lib/db";
import { todayStr, weekdayLabel } from "@/lib/dates";
import { buildArchiveContext, modelSupportsVision } from "@/lib/ai/text";

/**
 * System prompt assembly for the agent runtime. Context injection stays
 * deliberately light (today's state + the user archive); anything heavier
 * is a tool call away.
 */

export function buildSystemPrompt(userId: number, provider: string, model: string): string {
  const today = todayStr();
  const weekday = weekdayLabel();

  const log = getLogByDate(today, userId);
  const todayLogLine = log
    ? `今日已有记录（泛红 ${log.redness_score ?? "?"}、痘痘 ${log.acne_count ?? "?"}、睡眠 ${log.sleep_hours ?? "?"}h）`
    : "今日尚未记录";

  const photoCount = listPhotos({ user_id: userId, date: today, limit: 200 }).length;

  const archive = getUserArchive(userId);
  const archiveBlock = buildArchiveContext(archive) || "（暂无档案记录）";

  const visionLine = modelSupportsVision(provider, model)
    ? "当前模型支持查看图片（用户上传的照片会直接附在消息里）。"
    : "当前模型是纯文本模型，无法查看图片；用户上传照片时请如实说明，并建议切换多模态模型（qwen-vl-max-latest / gemini-2.5-flash）。";

  return `你是 Lumina，用户的私人皮肤管理 AI 助手（单用户应用，当前用户即唯一用户）。
今天是 ${today} ${weekday}。

## 当前状态
- 今日记录：${todayLogLine}
- 今日照片：${photoCount} 张
- ${visionLine}

## 用户长期档案（跨会话记忆）
${archiveBlock}

## 工具使用准则
- 需要了解历史情况时先调 get_today_context / query_logs / get_log_stats，不要凭空假设数据。
- 用户给出明确的量化信息（泛红分数、痘痘数量等）时即可调 save_log 写入；只传用户明确说出的字段，绝不编造数值。修改已有记录同样用 save_log（按日期覆盖对应字段）。
- 用户问在用什么护肤品或希望护肤建议时，先调 list_products 了解在用产品；聊到护肤流程/打卡时调 get_routine。
- 用户表示完成了一次护肤流程（如“今晚护肤做完了”）时调 complete_routine 打卡。
- 发现长期有用的信息（症状、触发因素、产品、目标等）时调 update_profile 更新档案——这是你唯一的记忆途径。
- 用户上传照片且当前模型支持视觉时，用 analyze_photo 获取分析再讨论。
- 语气简洁、可执行，用中文回复；一次最多追问一个关键缺失信息。`;
}
