// Centralised configuration + tiny .env loader.
// We avoid a dotenv dependency: Node >=20.12 ships `process.loadEnvFile`.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = join(__dirname, "..");

// Load .env from the project root if present (optional — everything has a default).
const envPath = join(PROJECT_ROOT, ".env");
if (existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    /* ignore malformed .env — env vars can still come from the shell */
  }
}

export const config = {
  /** Optional — the Agent SDK also works off an existing Claude Code login. */
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? "",
  /** Optional — raises GitHub rate limits and enables --open-pr. */
  GITHUB_TOKEN: process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? "",
  /** Where target repos are cloned at runtime. */
  WORKDIR: join(PROJECT_ROOT, "workdir"),
  /** Where per-run artifacts are written. */
  RUNS_DIR: join(PROJECT_ROOT, "runs"),
  /** Model alias passed to the Agent SDK ('inherit' uses the CLI default). */
  MODEL: process.env.AGENT_MODEL ?? "inherit",
  /** Max validate->fix retry cycles. */
  MAX_FIX_ATTEMPTS: Number(process.env.MAX_FIX_ATTEMPTS ?? 3),
};
