/**
 * Core agent runtime types. Shared by the provider layer, the db layer
 * (conversation persistence) and the API surface. This module must stay
 * dependency-free to avoid import cycles.
 */

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AgentMessage {
  role: "user" | "assistant" | "tool";
  content: string;
  /** assistant messages that requested tool executions */
  toolCalls?: ToolCall[];
  /** tool results: which call they answer */
  toolCallId?: string;
  toolName?: string;
  /** user messages: photo attachments (resolved to ids, not inline data) */
  photoIds?: number[];
}

export interface StoredAgentMessage extends AgentMessage {
  id: number;
  conversationId: number;
  createdAt: string;
}

export interface Conversation {
  id: number;
  userId: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type TurnEventType =
  | "tool_start"
  | "tool_end"
  | "assistant_message"
  | "assistant_delta"
  | "done"
  | "error";

export interface TurnEvent {
  seq: number;
  type: TurnEventType;
  toolName?: string;
  ok?: boolean;
  display: string;
  /** assistant_delta: incremental text chunk (live streaming only) */
  delta?: string;
  /** done: the full AgentTurnResponse payload (sent by the SSE route) */
  payload?: unknown;
}

/**
 * A successful tool execution's contribution to the turn response.
 * Discriminated union — memory/comparison variants are pre-registered for
 * Phase 9/10 so the wire shape stays stable.
 */
export type WrittenLogData =
  | { type: "log"; date: string; fields: string[] }
  | {
      type: "photo_analysis";
      photoId: number;
      redness: number | null;
      acneCount: number | null;
      summary: string;
    }
  | {
      type: "routine_completion";
      routineType: "morning" | "evening";
      created: boolean;
      streakDays: number;
    }
  | { type: "memory"; memoryId: number; kind: string; content: string }
  | { type: "comparison"; comparisonId: number; overall: string };
