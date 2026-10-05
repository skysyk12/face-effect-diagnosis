import { z } from "zod";
import {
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
