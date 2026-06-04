// Resolve the PRE-FIX commit to operate on.
//
// Why this matters: reviewers validate against issues that ALREADY have merged
// PRs. If we operated on HEAD, the fix would already be present and the run would
// prove nothing. So we check out the repo state immediately BEFORE the fix landed:
// the first parent of the closing PR's merge commit.

import { config } from "./config.js";
import { log } from "./util.js";
import {
  type RepoRef,
  type ClosingPR,
  findClosingPR,
  fetchPR,
  parentOfCommit,
} from "./github.js";

export interface BaseResolution {
  baseSha: string;
  /** How we arrived at baseSha — recorded in the run artifact for reproducibility. */
  source: string;
  closingPR: ClosingPR | null;
}

export interface BaseRefOptions {
  /** Explicit commit SHA to use as the base (highest precedence). */
  baseRef?: string;
  /** Explicit PR number whose merge-commit parent becomes the base. */
  basePr?: number;
}

export async function resolveBase(
  ref: RepoRef,
  opts: BaseRefOptions = {},
): Promise<BaseResolution> {
  // 1. Explicit commit override.
  if (opts.baseRef) {
    return { baseSha: opts.baseRef, source: `--base-ref ${opts.baseRef}`, closingPR: null };
  }

  // 2. Explicit PR override.
  if (opts.basePr) {
    const pr = await fetchPR(ref, opts.basePr);
    if (!pr.mergeCommitSha) throw new Error(`PR #${opts.basePr} has no merge commit.`);
    const baseSha = await parentOfCommit(ref, pr.mergeCommitSha);
    return { baseSha, source: `parent of PR #${pr.number} merge commit`, closingPR: pr };
  }

  // 3. Auto: find the merged PR that closed the issue, take its merge-commit parent.
  const pr = await findClosingPR(ref);
  if (pr?.mergeCommitSha) {
    const baseSha = await parentOfCommit(ref, pr.mergeCommitSha);
    log(`  resolved closing PR #${pr.number} -> pre-fix base ${baseSha.slice(0, 12)}`, "gray");
    return { baseSha, source: `parent of closing PR #${pr.number} merge commit`, closingPR: pr };
  }

  throw new Error(
    `Could not auto-resolve a pre-fix base for ${ref.owner}/${ref.repo}#${ref.number}. ` +
      `Pass --base-ref <sha> or --base-pr <n> explicitly.`,
  );
}

/** A short, filesystem-safe run id for the issue. */
export function runId(ref: RepoRef): string {
  return `${ref.owner}-${ref.repo}-${ref.number}`;
}

export const DEFAULT_BRANCH_PREFIX = "go-issue-agent/fix-";
export { config };
