// Clone / checkout / diff management for the target repository.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { ensureDir, git, log, run } from "./util.js";
import type { RepoRef } from "./github.js";

export interface Checkout {
  dir: string;
  baseSha: string;
  branch: string;
}

function repoDirFor(ref: RepoRef): string {
  return join(config.WORKDIR, `${ref.owner}__${ref.repo}`);
}

/** Clone the repo (full history — needed to check out historical base commits) or reuse + fetch. */
export async function ensureRepo(ref: RepoRef): Promise<string> {
  ensureDir(config.WORKDIR);
  const dir = repoDirFor(ref);
  const url = `https://github.com/${ref.owner}/${ref.repo}.git`;

  if (existsSync(join(dir, ".git"))) {
    log(`  reusing clone at ${dir}, fetching...`, "gray");
    await git(dir, "fetch", "--all", "--quiet");
    return dir;
  }

  log(`  cloning ${url} ...`, "gray");
  const r = await run("git", ["clone", "--quiet", url, dir], { timeoutMs: 600_000 });
  if (r.code !== 0) throw new Error(`clone failed: ${r.stderr}`);
  return dir;
}

/**
 * Check out the pre-fix base commit on a fresh work branch.
 * Hard-resets and cleans so each run starts from a pristine state.
 */
export async function checkoutBase(
  ref: RepoRef,
  baseSha: string,
  branchName: string,
): Promise<Checkout> {
  const dir = repoDirFor(ref);

  // Discard anything from a prior run.
  await git(dir, "checkout", "--quiet", "--detach", baseSha).catch(async () => {
    // Base commit might not be present in a shallow clone — unshallow and retry.
    await run("git", ["fetch", "--unshallow"], { cwd: dir });
    await git(dir, "checkout", "--quiet", "--detach", baseSha);
  });
  await git(dir, "reset", "--hard", baseSha);
  await git(dir, "clean", "-fdx");

  // Delete a stale branch of the same name, then create fresh.
  await run("git", ["branch", "-D", branchName], { cwd: dir });
  await git(dir, "checkout", "--quiet", "-b", branchName);

  return { dir, baseSha, branch: branchName };
}

/** Unified diff of all changes the agent made relative to the base commit. */
export async function diffFromBase(co: Checkout): Promise<string> {
  // Stage everything (incl. new files) so the diff is complete, then diff against base.
  await git(co.dir, "add", "-A");
  return git(co.dir, "diff", "--cached", co.baseSha);
}

/** List of changed files relative to base (used to scope tests + report). */
export async function changedFiles(co: Checkout): Promise<string[]> {
  await git(co.dir, "add", "-A");
  const out = await git(co.dir, "diff", "--cached", "--name-only", co.baseSha);
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}
