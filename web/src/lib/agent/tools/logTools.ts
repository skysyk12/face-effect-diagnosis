import { z } from "zod";
import {
  attachPhotosToLog,
  getLogByDate,
  getLogStats,
  getLogsInRange,
  listPhotos,
  upsertLog,
} from "@/lib/db";
import { daysBefore, isDateStr, todayStr } from "@/lib/dates";
import { dateSchema, defineTool } from "./registry";

/** Log query / stats / today-context / save tools. */

const DEFAULT_DAYS = 14;

export const queryLogsTool = defineTool({
  name: "query_logs",
  description:
    "查询历史皮肤日志。返回日期、泛红分数(0-10)、痘痘数量、睡眠时长、触发因素、备注。需要了解历史情况时先调用，不要凭空假设数据。",
  inputSchema: z.object({
    from: dateSchema.optional().describe("起始日期（含）"),
    to: dateSchema.optional().describe("结束日期（含）"),
    days: z.number().int().positive().max(365).optional().describe("最近 N 天，默认 14"),
    limit: z.number().int().positive().max(200).optional().describe("最多返回条数，默认 30"),
  }),
  execute: async (input, ctx) => {
    const today = todayStr();
    const from = input.from ?? (input.to ? undefined : daysBefore(today, input.days ?? DEFAULT_DAYS));
    const logs = getLogsInRange({
      from,
      to: input.to ?? (input.from ? today : undefined),
      userId: ctx.userId,
      limit: input.limit ?? 30,
    });
    return {
      result: { count: logs.length, logs },
      display: `已查询 ${logs.length} 条记录（${from ?? "全部"} 起）`,
    };
  },
});

export const getLogStatsTool = defineTool({
  name: "get_log_stats",
  description:
    "统计最近 N 天的泛红/痘痘/睡眠均值与环比趋势、记录天数、高频触发因素。回答“最近怎么样/有没有好转”这类问题时调用。",
  inputSchema: z.object({
    days: z.number().int().positive().max(365).optional().describe("统计窗口天数，默认 30"),
  }),
  execute: async (input, ctx) => {
    const days = input.days ?? 30;
    const stats = getLogStats(days, ctx.userId);
    return { result: stats, display: `已统计最近 ${days} 天趋势` };
  },
});

export const getTodayContextTool = defineTool({
  name: "get_today_context",
  description:
    "获取今日状态：今日记录（是否已记录、泛红/痘痘/睡眠）、近 7 天摘要、今日照片。开始处理用户请求时调用以了解现状。",
  inputSchema: z.object({}),
  execute: async (_input, ctx) => {
    const today = todayStr();
    const log = getLogByDate(today, ctx.userId);
    const stats = getLogStats(7, ctx.userId);
    const photos = listPhotos({ user_id: ctx.userId, date: today, limit: 50 });
    return {
      result: { today, log, last_7_days: stats, today_photos: photos.length },
      display: log ? "已获取今日情况（今日已有记录）" : "已获取今日情况（今日尚未记录）",
    };
  },
});

export const saveLogTool = defineTool({
  name: "save_log",
  description:
    "保存或修改某日的皮肤记录。只传用户明确给出的字段，未提到的字段保持原值；修改已有记录同样用本工具（按日期定位）。用户给出量化信息（泛红分数、痘痘数量等）时即可调用。",
  inputSchema: z.object({
    date: dateSchema.optional().describe("记录日期，默认今天"),
    redness: z.number().int().min(0).max(10).optional().describe("泛红程度 0-10"),
    acne_count: z.number().int().min(0).optional().describe("痘痘数量"),
    sleep_hours: z.number().positive().max(24).optional().describe("睡眠时长（小时）"),
    triggers: z.array(z.string()).optional().describe("触发因素（甜食、熬夜、压力等）"),
    notes: z.string().optional().describe("症状备注"),
    replace_notes: z.boolean().optional().describe("true 时替换而非追加备注，默认追加"),
    photo_ids: z.array(z.number().int()).optional().describe("关联的照片 id 列表"),
  }),
  execute: async (input, ctx) => {
    const date = input.date ?? todayStr();
    if (!isDateStr(date)) {
      return { result: { ok: false, error: `日期格式无效: ${date}` }, display: "保存失败：日期无效" };
    }

    const { log, created, updatedFields } = upsertLog({
      date,
      user_id: ctx.userId,
      redness_score: input.redness,
      acne_count: input.acne_count,
      sleep_hours: input.sleep_hours,
      triggers: input.triggers,
      notes: input.notes,
      replace_notes: input.replace_notes,
    });

    if (input.photo_ids?.length) {
      attachPhotosToLog(input.photo_ids, log.id);
    }

    const fields = [...updatedFields, ...(input.photo_ids?.length ? ["photo_ids"] : [])];
    return {
      result: { ok: true, created, date, log },
      display: `${created ? "已创建" : "已更新"} ${date} 的记录${fields.length ? `（${fields.join("、")}）` : ""}`,
      writtenLog: { type: "log" as const, date, fields },
    };
  },
});
