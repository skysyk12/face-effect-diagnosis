import { invalidate } from "./hooks";

/** 缓存键工厂：集中管理 useQuery 的 key（替代散落字符串）。 */
export const keys = {
  logs: (days: number) => `logs:${days}`,
  archive: "archive",
  insights: (days: number) => `insights:${days}`,
  products: "products",
  routine: "routine",
  memories: (status: "active" | "superseded") => `memories:${status}`,
  weeklyReports: "weeklyReports",
} as const;

const RANGES = [7, 30, 90, 365] as const;

/** 记忆列表按 status 分键缓存；任何记忆写操作两档都要失效。 */
export function invalidateMemories(): void {
  invalidate(keys.memories("active"));
  invalidate(keys.memories("superseded"));
}

/** 照片增删改后的失效集合：照片列表挂在 logs 键上，趋势/洞察一并刷新。 */
export function invalidatePhotoData(): void {
  for (const d of RANGES) {
    invalidate(keys.logs(d));
    invalidate(keys.insights(d));
  }
}

/** Agent 写操作（聊天回合）后的标准失效集合：logs + archive + memories + 四档 insights。 */
export function invalidateAfterAgentWrite(): void {
  invalidate(keys.archive);
  invalidate(keys.products);
  invalidate(keys.routine);
  invalidateMemories();
  for (const d of RANGES) {
    invalidate(keys.logs(d));
    invalidate(keys.insights(d));
  }
}
