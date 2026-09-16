import { z } from "zod";
import { getUserArchive, getUserArchiveEvents, upsertUserArchive } from "@/lib/db";
import { defineTool } from "./registry";

/** Cross-session memory tools backed by the user archive. */

export const getProfileTool = defineTool({
  name: "get_profile",
  description: "读取用户长期档案：症状、触发因素、护肤流程、产品、目标、偏好、风险备注、最新状态。",
  inputSchema: z.object({}),
  execute: async (_input, ctx) => {
    const archive = getUserArchive(ctx.userId);
    const events = getUserArchiveEvents(ctx.userId, 5);
    return { result: { archive, recent_events: events }, display: "已读取你的长期档案" };
  },
});

export const updateProfileTool = defineTool({
  name: "update_profile",
  description:
    "更新用户长期档案（跨会话记忆，合并去重，不覆盖已有条目）。发现长期有用的信息时调用——这是你唯一的记忆途径，用户的过敏、习惯、目标等都应记录。",
  inputSchema: z.object({
    symptoms: z.array(z.string()).optional().describe("长期症状"),
    triggers: z.array(z.string()).optional().describe("触发因素（如对某食物过敏）"),
    routines: z.array(z.string()).optional().describe("护肤流程"),
    products: z.array(z.string()).optional().describe("在用产品"),
    goals: z.array(z.string()).optional().describe("护肤目标"),
    preferences: z.array(z.string()).optional().describe("用户偏好"),
    risk_notes: z.array(z.string()).optional().describe("风险备注"),
    latest_state: z.string().optional().describe("最新状态一句话总结"),
  }),
  execute: async (input, ctx) => {
    const update: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) update[key] = value;
    }
    if (Object.keys(update).length === 0) {
      return { result: { ok: false, error: "没有可更新的字段" }, display: "档案无变化" };
    }
    upsertUserArchive(
      ctx.userId,
      update,
      "agent",
      typeof input.latest_state === "string" ? input.latest_state : "",
    );
    return {
      result: { ok: true, updated: Object.keys(update) },
      display: `已更新长期档案（${Object.keys(update).join("、")}）`,
    };
  },
});
