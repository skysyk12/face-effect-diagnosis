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

export type TurnEventType = "tool_start" | "tool_end" | "assistant_message" | "error";

export interface TurnEvent {
  seq: number;
  type: TurnEventType;
  toolName?: string;
  ok?: boolean;
  display: string;
}

/** A successful tool execution's contribution to the turn response. */
export interface WrittenLogData {
  type: "log";
  date: string;
  fields: string[];
}
