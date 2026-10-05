import type Database from "better-sqlite3";
import type { AgentMessage, Conversation, StoredAgentMessage } from "@/lib/agent/types";
import { getDb } from "./index";

/**
 * Conversation & message persistence for the agent runtime.
 * Messages are stored in the neutral AgentMessage shape; tool activity is
 * part of the history (assistant tool_calls + tool results) so a resumed
 * conversation can be replayed to the model verbatim.
 */

interface ConversationRow {
  id: number;
  user_id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: number;
  conversation_id: number;
  role: "user" | "assistant" | "tool";
  content: string;
  tool_calls_json: string | null;
  tool_call_id: string | null;
  tool_name: string | null;
  photo_ids_json: string | null;
  created_at: string;
}

function toConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toStoredMessage(row: MessageRow): StoredAgentMessage {
  let toolCalls: AgentMessage["toolCalls"];
  if (row.tool_calls_json) {
    try {
      const parsed = JSON.parse(row.tool_calls_json);
      if (Array.isArray(parsed)) toolCalls = parsed;
    } catch {
      /* leave undefined */
    }
  }
  let photoIds: number[] | undefined;
  if (row.photo_ids_json) {
    try {
      const parsed = JSON.parse(row.photo_ids_json);
      if (Array.isArray(parsed)) photoIds = parsed.map(Number).filter(Number.isInteger);
    } catch {
      /* leave undefined */
    }
  }
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    toolCalls,
    toolCallId: row.tool_call_id ?? undefined,
    toolName: row.tool_name ?? undefined,
    photoIds,
    createdAt: row.created_at,
  };
}

export function createConversation(userId: number, title = "新对话"): Conversation {
  const db = getDb();
  const info = db
    .prepare("INSERT INTO conversations (user_id, title) VALUES (?, ?)")
    .run(userId, title);
  return getConversation(info.lastInsertRowid as number, userId)!;
}

export function getConversation(id: number, userId: number): Conversation | null {
  const row = getDb()
    .prepare("SELECT * FROM conversations WHERE id = ? AND user_id = ? LIMIT 1")
    .get(id, userId) as ConversationRow | undefined;
  return row ? toConversation(row) : null;
}

export function listConversations(userId: number): Conversation[] {
  const rows = getDb()
    .prepare("SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC, id DESC")
    .all(userId) as ConversationRow[];
  return rows.map(toConversation);
}

export function deleteConversation(id: number, userId: number): boolean {
  const db = getDb();
  const info = db
    .prepare("DELETE FROM conversations WHERE id = ? AND user_id = ?")
    .run(id, userId);
  return info.changes > 0;
}

export function renameConversation(id: number, userId: number, title: string): void {
  getDb()
    .prepare(
      "UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?",
    )
    .run(title, id, userId);
}

export function touchConversation(id: number): void {
  getDb()
    .prepare("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(id);
}

/**
 * Messages of a conversation, oldest first. With `limit`, returns the
 * latest `limit` messages (still oldest-first) for context windowing.
 */
export function getConversationMessages(
  conversationId: number,
  limit = 40,
): StoredAgentMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM (
         SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?
       ) ORDER BY id ASC`,
    )
    .all(conversationId, limit) as MessageRow[];
  return rows.map(toStoredMessage);
}

/** Earliest messages of a conversation (oldest first) — used for title generation. */
export function getFirstMessages(conversationId: number, limit = 4): StoredAgentMessage[] {
  const rows = getDb()
    .prepare("SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC LIMIT ?")
    .all(conversationId, limit) as MessageRow[];
  return rows.map(toStoredMessage);
}

export function appendMessage(conversationId: number, msg: AgentMessage): number {
  const db: Database.Database = getDb();
  const info = db
    .prepare(
      `INSERT INTO messages (conversation_id, role, content, tool_calls_json, tool_call_id, tool_name, photo_ids_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      conversationId,
      msg.role,
      msg.content ?? "",
      msg.toolCalls ? JSON.stringify(msg.toolCalls) : null,
      msg.toolCallId ?? null,
      msg.toolName ?? null,
      msg.photoIds ? JSON.stringify(msg.photoIds) : null,
    );
  touchConversation(conversationId);
  return info.lastInsertRowid as number;
}
