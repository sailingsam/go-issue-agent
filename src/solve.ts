#!/usr/bin/env tsx
// CLI entry point.
//
// Usage:
//   npm run solve -- <issue-url|owner/repo#n> [options]
//
// Options:
//   --base-ref <sha>   Use this commit as the pre-fix base (highest precedence).
//   --base-pr  <n>     Use the parent of PR #n's merge commit as the base.
//   --open-pr          Push the branch and open a real PR (needs write-scoped GITHUB_TOKEN).
//   --interactive, -i  Pause after PLAN to approve / revise / abort before code is written.
//   --trace            Print each agent tool call.

import { solve } from "./orchestrator.js";
import { log } from "./util.js";

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--open-pr") flags.openPr = true;
    else if (a === "--interactive" || a === "-i") flags.interactive = true;
    else if (a === "--trace") flags.trace = true;
    else if (a === "--base-ref") flags.baseRef = argv[++i];
    else if (a === "--base-pr") flags.basePr = argv[++i];
    else positional.push(a);
  }
  return { positional, flags };
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const issue = positional[0];
  if (!issue) {
    log("Usage: npm run solve -- <issue-url|owner/repo#n> [--base-ref <sha>] [--base-pr <n>] [--interactive] [--open-pr] [--trace]", "yellow");
    process.exit(1);
  }

  const result = await solve({
    issue,
    baseRef: flags.baseRef as string | undefined,
    basePr: flags.basePr ? Number(flags.basePr) : undefined,
    openPr: Boolean(flags.openPr),
    trace: Boolean(flags.trace),
    interactive: Boolean(flags.interactive),
  });

  log(`\n${"=".repeat(60)}`, "gray");
  log(`${result.ok ? "✅ DONE" : "⚠️  DONE (validation not fully green)"}`, result.ok ? "green" : "yellow");
  log(`  base commit : ${result.baseSha.slice(0, 12)}`);
  log(`  changed     : ${result.changedFiles.join(", ") || "(none)"}`);
  log(`  PR title    : ${result.prTitle}`);
  if (result.prUrl) log(`  PR url      : ${result.prUrl}`, "green");
  log(`  artifacts   : ${result.runDir}`, "cyan");
}

main().catch((err) => {
  log(`\n❌ ${err.stack ?? err.message ?? err}`, "red");
  process.exit(1);
});
