import { z } from "zod";
import type { ToolSpec } from "@/lib/ai/providers";
import type { WrittenLogData } from "@/lib/agent/types";

/**
 * Tool registry. A tool is a zod schema (which doubles as the JSON Schema
 * sent to providers via z.toJSONSchema) plus an executor returning a
 * machine result and a human-readable `display` line for the UI activity
 * feed.
 */

export interface ToolContext {
  userId: number;
  provider: string;
  model: string;
}

export interface ToolOutput {
  /** machine-readable result, fed back to the model as the tool message */
  result: unknown;
  /** short Chinese sentence for the client's tool-activity timeline */
  display: string;
  /** set by save_log — drives the inline data card in the chat UI */
  writtenLog?: WrittenLogData;
}

export interface ToolDefinition<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  inputSchema: S;
  execute: (input: z.output<S>, ctx: ToolContext) => Promise<ToolOutput>;
}

export function defineTool<S extends z.ZodType>(
  def: ToolDefinition<S>,
): ToolDefinition<S> {
  return def;
}

/** YYYY-MM-DD string, calendar-validated at execution time via isDateStr. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 格式")
  .describe("日期，YYYY-MM-DD");

/** Convert registered tools to the provider-neutral ToolSpec list. */
export function toolSpecs(tools: Record<string, ToolDefinition>): ToolSpec[] {
  return Object.values(tools).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: z.toJSONSchema(tool.inputSchema, {
      target: "draft-7",
      io: "input",
    }) as Record<string, unknown>,
  }));
}
