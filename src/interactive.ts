// Optional human-in-the-loop approval gate (used by --interactive).
//
// After the PLAN stage the orchestrator can pause here, show the plan, and let the
// user approve it, send it back for revision with feedback, or abort. Without
// --interactive (or without a TTY) the pipeline stays fully autonomous.

import { createInterface } from "node:readline/promises";
import { log } from "./util.js";

export type PlanDecision =
  | { action: "approve" }
  | { action: "revise"; feedback: string }
  | { action: "abort" };

/** True only when we have a real interactive terminal to prompt on. */
export function canPrompt(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

/** Map a raw answer line to a decision. Pure — unit-testable without a TTY. */
export function parseDecision(answer: string): PlanDecision {
  const a = answer.trim();
  const lower = a.toLowerCase();
  if (a === "" || lower === "y" || lower === "yes") return { action: "approve" };
  if (lower === "n" || lower === "no") return { action: "abort" };
  return { action: "revise", feedback: a };
}

export async function reviewPlan(planText: string): Promise<PlanDecision> {
  // Show the plan, then ask what to do.
  log(`\n${"─".repeat(60)}`, "gray");
  log("PLAN — review before implementation:", "bold");
  log(`${"─".repeat(60)}`, "gray");
  process.stdout.write(`${planText}\n`);
  log(`${"─".repeat(60)}`, "gray");
  log("  [Enter]/y = approve and implement", "cyan");
  log("  n         = abort (keep artifacts, no code changes)", "cyan");
  log("  <text>    = send feedback to revise the plan, then review again", "cyan");

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return parseDecision(await rl.question("\n> "));
  } finally {
    rl.close();
  }
}
