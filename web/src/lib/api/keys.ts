import { invalidate } from "./hooks";

/** 缓存键工厂：集中管理 useQuery 的 key（替代散落字符串）。 */
export const keys = {
  logs: (days: number) => `logs:${days}`,
  archive: "archive",
  insights: (days: number) => `insights:${days}`,
  products: "products",
  routine: "routine",
} as const;

const RANGES = [7, 30, 90, 365] as const;

/** Agent 写操作（聊天回合）后的标准失效集合：logs + archive + 四档 insights。 */
export function invalidateAfterAgentWrite(): void {
  invalidate(keys.archive);
  for (const d of RANGES) {
    invalidate(keys.logs(d));
    invalidate(keys.insights(d));
  }
}
