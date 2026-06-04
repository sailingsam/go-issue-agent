// Thin wrapper around the Claude Agent SDK `query()` loop.
//
// Each agentic stage calls runAgent() with a stage-specific system prompt and the
// set of built-in tools it is allowed to use. The agent runs fully autonomously
// (no permission prompts) against the cloned repo as its working directory.

import { query } from "@anthropic-ai/claude-agent-sdk";
import { config } from "./config.js";
import { log } from "./util.js";

export type Tool = "Read" | "Write" | "Edit" | "Bash" | "Glob" | "Grep";

export interface AgentRun {
  /** The agent's final result text (the stage artifact for read-only stages). */
  text: string;
  /** Number of tool calls made — recorded for transparency. */
  toolCalls: number;
  ok: boolean;
}

export interface RunAgentOptions {
  cwd: string;
  systemPrompt: string;
  prompt: string;
  allowedTools: Tool[];
  /** Surface a one-line trace of each tool call to stderr. */
  trace?: boolean;
  maxTurns?: number;
}

export async function runAgent(opts: RunAgentOptions): Promise<AgentRun> {
  let finalText = "";
  let toolCalls = 0;
  let ok = true;

  for await (const message of query({
    prompt: opts.prompt,
    options: {
      cwd: opts.cwd,
      systemPrompt: opts.systemPrompt,
      // Fully autonomous: this runs in an isolated clone, no human in the loop.
      permissionMode: "bypassPermissions",
      allowedTools: opts.allowedTools,
      model: config.MODEL === "inherit" ? undefined : config.MODEL,
      maxTurns: opts.maxTurns ?? 60,
      // Don't inherit the host machine's Claude settings/sub-agents — keep runs hermetic.
      settingSources: [],
    },
  })) {
    const msg = message as any;
    if (!msg || typeof msg !== "object") continue;

    // The SDK wraps the Anthropic message: content blocks live at message.content.
    const blocks = msg.message?.content ?? msg.content;
    if (msg.type === "assistant" && Array.isArray(blocks)) {
      for (const block of blocks) {
        if (block?.type === "tool_use") {
          toolCalls++;
          if (opts.trace) {
            const input = JSON.stringify(block.input ?? {}).slice(0, 110);
            log(`    🔧 ${block.name}(${input})`, "gray");
          }
        }
      }
      continue;
    }

    if (msg.type === "result") {
      if (msg.subtype !== "success") {
        ok = false;
        log(`    ⚠ agent ended: ${msg.subtype ?? "unknown"} ${msg.error ?? ""}`, "yellow");
      }
      if (typeof msg.result === "string") finalText = msg.result;
    }
  }

  return { text: finalText.trim(), toolCalls, ok };
}
