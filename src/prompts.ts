// Loads the stage prompt markdown files and composes them with the shared preamble.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROMPTS_DIR = join(dirname(fileURLToPath(import.meta.url)), "prompts");

function load(name: string): string {
  return readFileSync(join(PROMPTS_DIR, `${name}.md`), "utf8");
}

const preamble = load("_preamble");

export type StageName = "localize" | "plan" | "implement" | "summarize";

/** Full system prompt for a stage = shared preamble + stage-specific instructions. */
export function systemPrompt(stage: StageName): string {
  return `${preamble}\n\n---\n\n${load(stage)}`;
}
