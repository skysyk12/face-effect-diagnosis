import { z } from "zod";
import {
  addRoutineStep,
  completeRoutine,
  getRoutineStreak,
  getRoutineSteps,
  isRoutineCompletedToday,
} from "@/lib/db/routine";
import { dateSchema, defineTool } from "./registry";

/** Routine read / completion tools for the chat agent. */

const routineTypeSchema = z
  .enum(["morning", "evening"])
  .describe("morning=早安流程，evening=晚安流程");

export const getRoutineTool = defineTool({
  name: "get_routine",
  description:
    "查询用户的护肤流程：早/晚安步骤清单、连续打卡天数、今日是否已完成。用户提到护肤流程/步骤/打卡情况时调用。",
  inputSchema: z.object({
    routine_type: routineTypeSchema.optional().describe("只看某一类流程；省略则返回早晚两个"),
  }),
  execute: async (input, ctx) => {
    const { morning, evening } = getRoutineSteps(ctx.userId);
    const format = (steps: typeof morning) =>
      steps.map((s) => `${s.step_order}. ${s.product_name}（${s.category}${s.notes ? ` · ${s.notes}` : ""}）`);

    if (input.routine_type) {
      const type = input.routine_type;
      const steps = type === "morning" ? morning : evening;
      return {
        result: {
          routine_type: type,
          steps,
          streak_days: getRoutineStreak(ctx.userId, type),
          completed_today: isRoutineCompletedToday(ctx.userId, type),
        },
        display: `已读取${type === "morning" ? "早安" : "晚安"}流程（${steps.length} 步）`,
      };
    }

    return {
      result: {
        morning: { steps: format(morning), streak_days: getRoutineStreak(ctx.userId, "morning") },
        evening: { steps: format(evening), streak_days: getRoutineStreak(ctx.userId, "evening") },
      },
      display: `已读取护肤流程（早安 ${morning.length} 步 / 晚安 ${evening.length} 步）`,
    };
  },
});

export const completeRoutineTool = defineTool({
  name: "complete_routine",
  description:
    "记录用户完成了一次护肤流程（打卡）。用户说“今晚护肤做完了/早安流程完成了”这类话时调用。幂等：同一天重复打卡不会产生重复记录。",
  inputSchema: z.object({
    routine_type: routineTypeSchema,
    date: dateSchema.optional().describe("打卡日期，默认今天"),
  }),
  execute: async (input, ctx) => {
    const { created } = completeRoutine(ctx.userId, input.routine_type, input.date);
    const label = input.routine_type === "morning" ? "早安" : "晚安";
    const streakDays = getRoutineStreak(ctx.userId, input.routine_type);
    return {
      result: {
        routine_type: input.routine_type,
        date: input.date ?? "今天",
        created,
        streak_days: streakDays,
      },
      display: created
        ? `已记录${label}流程打卡（连续 ${streakDays} 天）`
        : `今天${label}流程已打过卡`,
      writtenLog: {
        type: "routine_completion" as const,
        routineType: input.routine_type,
        created,
        streakDays,
      },
    };
  },
});

export const addRoutineStepTool = defineTool({
  name: "add_routine_step",
  description:
    "向早安/晚安流程模板追加一个步骤。用户描述自己的护肤流程顺序（如「早上：洁面→药膏→保湿→防晒」）时，按顺序逐步调用建立模板。优先用 product_id 关联产品库里的产品（先 list_products 拿 id），库里没有的产品用 product_name 自由文本。调用前先 get_routine 确认该步骤不存在，避免重复。",
  inputSchema: z.object({
    routine_type: routineTypeSchema,
    product_id: z.number().int().positive().optional().describe("产品库中的产品 id（优先）"),
    product_name: z.string().optional().describe("自由文本步骤名（产品不在库中时用）"),
    step_order: z.number().int().positive().optional().describe("步骤序号；省略则追加到末尾"),
    notes: z.string().optional().describe("执行要点（如「等 3-5 分钟成膜」）"),
  }),
  execute: async (input, ctx) => {
    if (input.product_id === undefined && !input.product_name) {
      return {
        result: { ok: false, error: "product_id 和 product_name 至少传一个" },
        display: "缺少步骤产品信息",
      };
    }
    const step = addRoutineStep(ctx.userId, {
      routine_type: input.routine_type,
      product_id: input.product_id,
      product_name: input.product_name,
      step_order: input.step_order,
      notes: input.notes ?? null,
    });
    if (!step) {
      return {
        result: { ok: false, error: input.product_id !== undefined ? `产品 #${input.product_id} 不存在` : "步骤创建失败" },
        display: "步骤创建失败",
      };
    }
    const label = input.routine_type === "morning" ? "早安" : "晚安";
    return {
      result: {
        ok: true,
        step_id: step.id,
        routine_type: input.routine_type,
        step_order: step.step_order,
        product_name: step.product_name,
      },
      display: `已添加${label}流程第 ${step.step_order} 步「${step.product_name}」`,
    };
  },
});
