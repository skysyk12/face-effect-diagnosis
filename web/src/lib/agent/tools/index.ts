import type { ToolDefinition } from "./registry";
import {
  getLogStatsTool,
  getTodayContextTool,
  queryLogsTool,
  saveLogTool,
} from "./logTools";
import { analyzePhotoTool, listPhotosTool, setPhotoDateTool } from "./photoTools";
import { getProfileTool, updateProfileTool } from "./profileTools";
import { listProductsTool, saveProductTool } from "./productTools";
import { addRoutineStepTool, completeRoutineTool, getRoutineTool } from "./routineTools";
import { saveMemoryTool, searchMemoriesTool } from "./memoryTools";
import { comparePhotosTool } from "./comparisonTools";

/**
 * The agent's tool set, assembled. Everything the AI can do to the app
 * goes through this registry — the loop refuses unknown tool names.
 */

export const AGENT_TOOLS: Record<string, ToolDefinition> = {
  [queryLogsTool.name]: queryLogsTool,
  [getLogStatsTool.name]: getLogStatsTool,
  [getTodayContextTool.name]: getTodayContextTool,
  [saveLogTool.name]: saveLogTool,
  [listPhotosTool.name]: listPhotosTool,
  [analyzePhotoTool.name]: analyzePhotoTool,
  [setPhotoDateTool.name]: setPhotoDateTool,
  [getProfileTool.name]: getProfileTool,
  [updateProfileTool.name]: updateProfileTool,
  [listProductsTool.name]: listProductsTool,
  [saveProductTool.name]: saveProductTool,
  [getRoutineTool.name]: getRoutineTool,
  [addRoutineStepTool.name]: addRoutineStepTool,
  [completeRoutineTool.name]: completeRoutineTool,
  [saveMemoryTool.name]: saveMemoryTool,
  [searchMemoriesTool.name]: searchMemoriesTool,
  [comparePhotosTool.name]: comparePhotosTool,
};

/** Pre-execution labels for the UI activity feed ("正在…"). */
export const TOOL_START_LABELS: Record<string, string> = {
  query_logs: "正在查询历史记录…",
  get_log_stats: "正在统计近期趋势…",
  get_today_context: "正在获取今日情况…",
  save_log: "正在保存记录…",
  list_photos: "正在查看照片档案…",
  analyze_photo: "正在分析照片…",
  set_photo_date: "正在更正照片日期…",
  get_profile: "正在读取档案…",
  update_profile: "正在更新档案…",
  list_products: "正在查看产品清单…",
  save_product: "正在写入产品库…",
  get_routine: "正在读取护肤流程…",
  add_routine_step: "正在添加流程步骤…",
  complete_routine: "正在记录护肤完成…",
  save_memory: "正在保存记忆…",
  search_memories: "正在检索记忆…",
  compare_photos: "正在对比照片…",
};
