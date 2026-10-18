import type {
  ArchiveEvent,
  InsightsPayload,
  LogRow,
  PhotoEntry,
  PhotoRow,
  ProductRow,
  RoutineStepRow,
} from "@/types";
import type { RoutineCompletionRow } from "@/types";
import type { ModelInfo, ProviderInfo } from "@/lib/ai/models";
import type {
  AgentMessage,
  Conversation,
  StoredAgentMessage,
  TurnEvent,
  WrittenLogData,
} from "@/lib/agent/types";
import type { ModelSelection } from "@/lib/modelSelection";

/**
 * Typed API client — the single place the frontend touches the network.
 * Every endpoint's request/response shape lives here.
 */

export interface AgentTurnResponse {
  conversationId: number;
  userMessageId: number;
  assistantMessage: AgentMessage;
  events: TurnEvent[];
  writtenData: WrittenLogData[];
}

export interface UploadedPhoto {
  id: number;
  url: string;
  date: string;
  side: string;
  file: string;
}

export interface ModelsResponse {
  models: Record<string, ProviderInfo>;
  defaults: ModelSelection;
}

export interface ModelInfoWithCaps extends ModelInfo {}

/** Phase 10：照片对比结果（与 lib/db/comparisons.ts 对应，前端自有拷贝） */
export interface ComparisonMetricVal {
  before: number | null;
  after: number | null;
  delta: number | null;
}

export interface ComparisonResultData {
  comparable: boolean;
  reason?: string;
  overall: "improved" | "worsened" | "stable" | "unclear";
  metrics: { redness: ComparisonMetricVal; acne: ComparisonMetricVal };
  findings: string[];
  narrative: string;
  caveats: string;
}

export interface ComparisonItem {
  id: number;
  before_photo_id: number;
  after_photo_id: number;
  result: ComparisonResultData;
  model: string;
  created_at: string | null;
  before: { photo_id: number; date: string | null };
  after: { photo_id: number; date: string | null };
}

export interface WeeklyReportItem {
  id: number;
  week_start: string;
  content: string;
  model: string;
  log_days: number;
  created_at: string | null;
  updated_at: string | null;
}

/** /api/memories 的行形状（与 lib/db/memories.ts 的 MemoryRow 对应，前端自有拷贝避免引入服务端模块） */
export interface MemoryItem {
  id: number;
  user_id: number;
  kind: "fact" | "preference" | "episode" | "insight" | "plan";
  content: string;
  tags: string[];
  source: "agent" | "extractor" | "manual";
  source_ref: string | null;
  importance: number;
  status: "active" | "superseded" | "deleted";
  created_at: string;
  updated_at: string;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `请求失败 (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const api = {
  // ===== Conversations / agent =====
  listConversations: () =>
    request<{ conversations: Conversation[] }>("/api/conversations"),

  getConversation: (id: number) =>
    request<{ conversation: Conversation; messages: StoredAgentMessage[] }>(
      `/api/conversations/${id}`,
    ),

  createConversation: () =>
    postJson<{ conversation: Conversation; turn: AgentTurnResponse | null }>(
      "/api/conversations",
      {},
    ),

  deleteConversation: (id: number) =>
    request<void>(`/api/conversations/${id}`, { method: "DELETE" }),

  sendMessage: (
    id: number,
    body: { text: string; photoIds?: number[]; provider?: string; model?: string },
  ) => postJson<AgentTurnResponse>(`/api/conversations/${id}/messages`, body),

  /**
   * 流式发送：同一端点加 stream:true，TurnEvent 帧逐个回调
   * （assistant_delta 逐字、tool_start/end 实时、done 收尾）。
   */
  sendMessageStream: async (
    id: number,
    body: { text: string; photoIds?: number[]; provider?: string; model?: string },
    onEvent: (e: TurnEvent) => void,
  ): Promise<void> => {
    const res = await fetch(`/api/conversations/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, stream: true }),
    });
    if (!res.ok || !res.body) {
      let message = `请求失败 (${res.status})`;
      try {
        const data = (await res.json()) as { error?: unknown };
        if (data && data.error) message = String(data.error);
      } catch {
        /* keep default */
      }
      throw new Error(message);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const line = frame.trim();
        if (!line.startsWith("data:")) continue;
        try {
          onEvent(JSON.parse(line.slice(5).trim()) as TurnEvent);
        } catch {
          /* ignore malformed frame */
        }
      }
    }
  },

  /** 首轮回合后生成会话标题（幂等：仅在仍为"新对话"时生成） */
  generateTitle: (id: number, body: { provider?: string; model?: string }) =>
    postJson<{ title: string; generated: boolean }>(
      `/api/conversations/${id}/title`,
      body,
    ),

  // ===== Photos =====
  uploadPhotos: (files: File[]) => {
    const form = new FormData();
    for (const f of files) form.append("files", f);
    return request<{ photos: UploadedPhoto[]; errors: { file: string; error: string }[] }>(
      "/api/photos",
      { method: "POST", body: form },
    );
  },

  updatePhoto: (id: number, body: { side?: "left" | "right" | "unknown"; date?: string }) =>
    request<{ photo: PhotoRow }>(`/api/photos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  deletePhoto: (id: number) => request<{ ok: true }>(`/api/photos/${id}`, { method: "DELETE" }),

  // ===== Data views =====
  getLogs: (days: number) =>
    request<{ logs: LogRow[]; photos: PhotoEntry[] }>(`/api/logs?days=${days}`),

  getArchive: () =>
    request<{ archive: Record<string, unknown>; events: ArchiveEvent[] }>("/api/archive"),

  getModels: () => request<ModelsResponse>("/api/models"),

  syncInbox: () =>
    postJson<{ messages?: { text: string; error: boolean }[] }>("/api/sync-inbox", {}),

  // ===== Memories（长期记忆，Phase 9） =====
  listMemories: (status?: "active" | "superseded") =>
    request<{ memories: MemoryItem[] }>(
      `/api/memories${status ? `?status=${status}` : ""}`,
    ),

  addMemory: (body: { content: string; kind: string; tags?: string[]; importance?: number }) =>
    postJson<{ memory: MemoryItem; merged: boolean }>("/api/memories", body),

  setMemoryStatus: (id: number, status: "active" | "superseded" | "deleted") =>
    request<{ memory: MemoryItem }>(`/api/memories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),

  deleteMemory: (id: number) =>
    request<void>(`/api/memories/${id}`, { method: "DELETE" }),

  // ===== Insights =====
  getInsights: (days: number) => request<InsightsPayload>(`/api/insights?days=${days}`),

  // ===== 深度分析（Phase 10） =====
  getComparison: (before: number, after: number) =>
    request<{ comparison: ComparisonItem | null }>(
      `/api/photos/compare?before=${before}&after=${after}`,
    ),

  comparePhotos: (body: {
    before_photo_id: number;
    after_photo_id: number;
    refresh?: boolean;
    provider?: string;
    model?: string;
  }) => postJson<{ comparison: ComparisonItem; cached: boolean }>("/api/photos/compare", body),

  listWeeklyReports: () => request<{ reports: WeeklyReportItem[] }>("/api/insights/report"),

  generateWeeklyReport: (body?: { week_start?: string; provider?: string; model?: string }) =>
    postJson<{ report: WeeklyReportItem }>("/api/insights/report", body ?? {}),

  // ===== Products =====
  listProducts: () => request<{ products: ProductRow[] }>("/api/products"),

  createProduct: (body: {
    name: string;
    brand?: string | null;
    category: string;
    date_started?: string | null;
    is_active?: boolean;
    price?: number | null;
    ingredients?: string | null;
    notes?: string | null;
  }) => postJson<{ product: ProductRow }>("/api/products", body),

  updateProduct: (id: number, patch: Record<string, unknown>) =>
    request<{ product: ProductRow }>(`/api/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),

  deleteProduct: (id: number) => request<void>(`/api/products/${id}`, { method: "DELETE" }),

  // ===== Routine =====
  getRoutine: () =>
    request<{
      morning: RoutineStepRow[];
      evening: RoutineStepRow[];
      streaks: { morning: number; evening: number };
      todayCompleted: { morning: boolean; evening: boolean };
      recentCompletions: RoutineCompletionRow[];
    }>("/api/routine"),

  addRoutineStep: (body: {
    routine_type: "morning" | "evening";
    product_id?: number;
    product_name?: string;
    category?: string;
    step_order?: number;
    notes?: string | null;
  }) => postJson<{ step: RoutineStepRow }>("/api/routine/steps", body),

  updateRoutineStep: (id: number, patch: Record<string, unknown>) =>
    request<{ step: RoutineStepRow }>(`/api/routine/steps/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),

  swapRoutineSteps: (id: number, otherId: number) =>
    request<{ ok: boolean }>(`/api/routine/steps/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ swap_with: otherId }),
    }),

  deleteRoutineStep: (id: number) =>
    request<void>(`/api/routine/steps/${id}`, { method: "DELETE" }),

  completeRoutine: (routineType: "morning" | "evening", date?: string) =>
    postJson<{ created: boolean }>("/api/routine/completions", {
      routine_type: routineType,
      ...(date ? { date } : {}),
    }),

  getRoutineSuggestions: (body: {
    skin_type: string;
    concerns: string[];
    current_products?: string;
    budget: string;
    provider?: string;
    model?: string;
  }) =>
    postJson<{ suggestion: string }>("/api/routine/suggestions", body),
};
