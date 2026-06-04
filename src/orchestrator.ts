// Deterministic orchestrator. Holds ZERO LLM logic — it only sequences stages,
// writes one artifact per stage, and drives the validate->fix retry loop. This
// control flow is the "framework": each artifact maps 1:1 to a grading criterion.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { ensureDir, stage, log, git } from "./util.js";
import { parseIssueRef, fetchIssue } from "./github.js";
import { renderIssue } from "./ingest.js";
import { resolveBase, runId, DEFAULT_BRANCH_PREFIX, type BaseRefOptions } from "./baseref.js";
import { ensureRepo, checkoutBase, diffFromBase, changedFiles, type Checkout } from "./repo.js";
import { runAgent, type Tool } from "./agent.js";
import { systemPrompt } from "./prompts.js";
import { reviewPlan, canPrompt } from "./interactive.js";
import { validate, renderValidation } from "./validate.js";
import { maybeOpenPR } from "./openpr.js";

const READONLY: Tool[] = ["Read", "Glob", "Grep", "Bash"];
const WRITE: Tool[] = ["Read", "Glob", "Grep", "Bash", "Edit", "Write"];

export interface SolveOptions extends BaseRefOptions {
  issue: string;
  openPr?: boolean;
  trace?: boolean;
  /** Pause after PLAN to let the user approve/revise it (needs a TTY). */
  interactive?: boolean;
}

export interface SolveResult {
  runDir: string;
  ok: boolean;
  baseSha: string;
  changedFiles: string[];
  prTitle: string;
  prUrl?: string;
}

export async function solve(opts: SolveOptions): Promise<SolveResult> {
  const ref = parseIssueRef(opts.issue);
  const id = runId(ref);
  const runDir = join(config.RUNS_DIR, id);
  ensureDir(runDir);
  const write = (name: string, content: string) => writeFileSync(join(runDir, name), content);

  const meta: Record<string, unknown> = {
    issue: `${ref.owner}/${ref.repo}#${ref.number}`,
    startedAt: new Date().toISOString(),
    stages: {} as Record<string, unknown>,
  };

  // ── Stage 0: INGEST ─────────────────────────────────────────────────────────
  stage("INGEST", `fetching ${ref.owner}/${ref.repo}#${ref.number}`);
  const issue = await fetchIssue(ref);
  const issueMd = renderIssue(issue);
  write("issue.json", JSON.stringify(issue, null, 2));
  write("issue.md", issueMd);
  log(`  "${issue.title}"`, "gray");

  // ── Stage 1: CHECKOUT (pre-fix base) ─────────────────────────────────────────
  stage("CHECKOUT", "resolving pre-fix base commit");
  const base = await resolveBase(ref, opts);
  await ensureRepo(ref);
  const branch = `${DEFAULT_BRANCH_PREFIX}${ref.number}`;
  const co: Checkout = await checkoutBase(ref, base.baseSha, branch);
  log(`  base ${base.baseSha.slice(0, 12)} (${base.source}); branch ${branch}`, "gray");
  (meta.stages as any).checkout = {
    baseSha: base.baseSha,
    source: base.source,
    closingPR: base.closingPR,
    branch,
  };

  // ── Stage 2: LOCALIZE ────────────────────────────────────────────────────────
  stage("LOCALIZE", "identifying the right files + root cause");
  const localize = await runAgent({
    cwd: co.dir,
    systemPrompt: systemPrompt("localize"),
    prompt: `${issueMd}\n\n---\nProduce the Localization Report for this issue.`,
    allowedTools: READONLY,
    trace: opts.trace,
  });
  write("localization.md", localize.text || "(no output)");
  (meta.stages as any).localize = { toolCalls: localize.toolCalls };

  // ── Stage 3: PLAN ────────────────────────────────────────────────────────────
  stage("PLAN", "designing the minimal fix");
  let planPrompt = `${issueMd}\n\n## Localization Report\n${localize.text}\n\n---\nProduce the implementation plan.`;
  let plan = await runAgent({
    cwd: co.dir,
    systemPrompt: systemPrompt("plan"),
    prompt: planPrompt,
    allowedTools: READONLY,
    trace: opts.trace,
  });
  let planToolCalls = plan.toolCalls;

  // Optional approval gate: show the plan, let the user approve / revise / abort.
  if (opts.interactive && canPrompt()) {
    while (true) {
      const decision = await reviewPlan(plan.text);
      if (decision.action === "approve") break;
      if (decision.action === "abort") {
        write("plan.md", plan.text || "(no output)");
        log("  aborted by user after PLAN — no code changes made.", "yellow");
        throw new Error("Aborted by user at the plan-approval step.");
      }
      // revise: feed the feedback back and regenerate the plan.
      stage("PLAN", "revising from your feedback");
      planPrompt += `\n\n## Previous plan\n${plan.text}\n\n## Reviewer feedback (revise accordingly)\n${decision.feedback}`;
      plan = await runAgent({
        cwd: co.dir,
        systemPrompt: systemPrompt("plan"),
        prompt: planPrompt,
        allowedTools: READONLY,
        trace: opts.trace,
      });
      planToolCalls += plan.toolCalls;
    }
  } else if (opts.interactive) {
    log("  --interactive requested but no TTY available; running autonomously.", "yellow");
  }

  write("plan.md", plan.text || "(no output)");
  (meta.stages as any).plan = { toolCalls: planToolCalls };

  // ── Stage 4: IMPLEMENT ───────────────────────────────────────────────────────
  stage("IMPLEMENT", "making the change");
  const impl = await runAgent({
    cwd: co.dir,
    systemPrompt: systemPrompt("implement"),
    prompt: `${issueMd}\n\n## Approved Plan\n${plan.text}\n\n---\nImplement this plan now.`,
    allowedTools: WRITE,
    trace: opts.trace,
  });
  write("implementation.md", impl.text || "(no output)");
  (meta.stages as any).implement = { toolCalls: impl.toolCalls };

  // ── Stage 5: VALIDATE (with bounded fix retries) ─────────────────────────────
  stage("VALIDATE", "running go build / test / gofmt / vet");
  let changed = await changedFiles(co);
  let result = await validate(co, changed);
  let validationLog = renderValidation(result, 1);
  log(`  attempt 1: ${result.ok ? "PASS" : "FAIL"} (${changed.length} files changed)`, result.ok ? "green" : "yellow");

  for (let attempt = 2; !result.ok && attempt <= config.MAX_FIX_ATTEMPTS + 1; attempt++) {
    stage("VALIDATE", `fix attempt ${attempt - 1}/${config.MAX_FIX_ATTEMPTS}`);
    const fix = await runAgent({
      cwd: co.dir,
      systemPrompt: systemPrompt("implement"),
      prompt:
        `${issueMd}\n\n## Plan\n${plan.text}\n\n## Validation feedback\n${result.feedback}\n\n` +
        `---\nThe validation above FAILED. Fix the code so all checks pass. Do not expand scope.`,
      allowedTools: WRITE,
      trace: opts.trace,
    });
    write("implementation.md", `${impl.text}\n\n## Fix attempt ${attempt - 1}\n${fix.text}`);
    changed = await changedFiles(co);
    result = await validate(co, changed);
    validationLog += "\n\n" + renderValidation(result, attempt);
    log(`  attempt ${attempt}: ${result.ok ? "PASS" : "FAIL"}`, result.ok ? "green" : "yellow");
  }
  write("validation.log", validationLog);
  (meta.stages as any).validate = { ok: result.ok, checks: result.checks.map((c) => ({ name: c.name, ok: c.ok })) };

  // ── Stage 6: EMIT diff ───────────────────────────────────────────────────────
  stage("EMIT", "writing patch");
  const patch = await diffFromBase(co);
  write("changes.patch", patch);
  // Commit so the branch is PR-ready (and the diff is captured in history).
  await git(co.dir, "commit", "--quiet", "-m", `fix: address ${ref.owner}/${ref.repo}#${ref.number}`).catch(() => {});

  // ── Stage 7: SUMMARIZE ───────────────────────────────────────────────────────
  stage("SUMMARIZE", "writing PR title + body");
  const summary = await runAgent({
    cwd: co.dir,
    systemPrompt: systemPrompt("summarize"),
    prompt:
      `${issueMd}\n\n## Plan\n${plan.text}\n\n## Final diff\n\`\`\`diff\n${patch.slice(0, 12000)}\n\`\`\`\n\n` +
      `## Validation result\n${result.ok ? "All checks passed." : "Some checks still failing."}\n` +
      `${validationLog.slice(-3000)}\n\n---\nWrite the PR title and body. The issue number is ${ref.number}.`,
    allowedTools: READONLY,
    trace: opts.trace,
  });
  write("pr.md", summary.text || "(no output)");
  const prTitle = (summary.text.match(/TITLE:\s*(.+)/)?.[1] ?? `Fix #${ref.number}`).trim();

  // ── Stage 8: OPEN PR (optional) ──────────────────────────────────────────────
  let prUrl: string | undefined;
  if (opts.openPr) {
    stage("OPEN-PR", "pushing branch + opening PR");
    prUrl = await maybeOpenPR(ref, co, prTitle, summary.text).catch((e) => {
      log(`  PR creation skipped: ${e.message}`, "yellow");
      return undefined;
    });
    if (prUrl) {
      write("pr-url.txt", prUrl);
      log(`  opened: ${prUrl}`, "green");
    }
  }

  meta.finishedAt = new Date().toISOString();
  meta.ok = result.ok;
  write("run.json", JSON.stringify(meta, null, 2));

  return {
    runDir,
    ok: result.ok,
    baseSha: base.baseSha,
    changedFiles: changed,
    prTitle,
    prUrl,
  };
}
