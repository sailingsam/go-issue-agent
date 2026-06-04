// Thin GitHub REST API client built on global fetch (Node 18+).
// No external SDK, no `gh` CLI dependency. Token is optional for public repos.

import { config } from "./config.js";

const API = "https://api.github.com";

export interface RepoRef {
  owner: string;
  repo: string;
  number: number;
}

export interface IssueData {
  owner: string;
  repo: string;
  number: number;
  title: string;
  body: string;
  state: string;
  url: string;
  labels: string[];
  comments: { author: string; body: string }[];
}

export interface ClosingPR {
  number: number;
  url: string;
  merged: boolean;
  mergeCommitSha: string | null;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "go-issue-agent",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (config.GITHUB_TOKEN) h.Authorization = `Bearer ${config.GITHUB_TOKEN}`;
  return h;
}

async function gh<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: headers() });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
      throw new Error(
        `GitHub rate limit hit. Set GITHUB_TOKEN in .env to raise it (60/hr -> 5000/hr).`,
      );
    }
    throw new Error(`GitHub API ${res.status} for ${path}: ${body.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

/** Parse a GitHub issue URL or `owner/repo#number` shorthand. */
export function parseIssueRef(input: string): RepoRef {
  const url = input.match(
    /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/,
  );
  if (url) return { owner: url[1], repo: url[2], number: Number(url[3]) };

  const short = input.match(/^([^/]+)\/([^/#]+)#(\d+)$/);
  if (short) return { owner: short[1], repo: short[2], number: Number(short[3]) };

  throw new Error(
    `Could not parse issue reference "${input}". ` +
      `Expected a GitHub issue URL or owner/repo#number.`,
  );
}

export async function fetchIssue(ref: RepoRef): Promise<IssueData> {
  const issue = await gh<any>(
    `/repos/${ref.owner}/${ref.repo}/issues/${ref.number}`,
  );
  const comments = await gh<any[]>(
    `/repos/${ref.owner}/${ref.repo}/issues/${ref.number}/comments?per_page=100`,
  );
  return {
    owner: ref.owner,
    repo: ref.repo,
    number: ref.number,
    title: issue.title ?? "",
    body: issue.body ?? "",
    state: issue.state ?? "unknown",
    url: issue.html_url ?? "",
    labels: (issue.labels ?? []).map((l: any) => (typeof l === "string" ? l : l.name)),
    comments: comments.map((c) => ({ author: c.user?.login ?? "?", body: c.body ?? "" })),
  };
}

/**
 * Find the merged PR that closed an issue, using the issue timeline.
 * Looks for `closed` events carrying a commit, and `cross-referenced` PRs.
 * Returns the most relevant merged PR (or null if none found).
 */
export async function findClosingPR(ref: RepoRef): Promise<ClosingPR | null> {
  const timeline = await gh<any[]>(
    `/repos/${ref.owner}/${ref.repo}/issues/${ref.number}/timeline?per_page=100`,
  );

  // 1. A `closed` event may carry the commit that closed the issue.
  const closedWithCommit = [...timeline]
    .reverse()
    .find((e) => e.event === "closed" && e.commit_id);
  if (closedWithCommit) {
    const prs = await gh<any[]>(
      `/repos/${ref.owner}/${ref.repo}/commits/${closedWithCommit.commit_id}/pulls`,
    ).catch(() => []);
    const merged = prs.find((p) => p.merged_at);
    if (merged) {
      return {
        number: merged.number,
        url: merged.html_url,
        merged: true,
        mergeCommitSha: merged.merge_commit_sha ?? closedWithCommit.commit_id,
      };
    }
  }

  // 2. Otherwise, scan cross-referenced PRs for a merged one.
  const candidates = timeline
    .filter((e) => e.event === "cross-referenced" && e.source?.issue?.pull_request)
    .map((e) => e.source.issue);
  for (const c of candidates.reverse()) {
    const pr = await fetchPR(ref, c.number).catch(() => null);
    if (pr?.merged) return pr;
  }

  return null;
}

export async function fetchPR(ref: RepoRef, prNumber: number): Promise<ClosingPR> {
  const pr = await gh<any>(`/repos/${ref.owner}/${ref.repo}/pulls/${prNumber}`);
  return {
    number: pr.number,
    url: pr.html_url,
    merged: Boolean(pr.merged_at),
    mergeCommitSha: pr.merge_commit_sha ?? null,
  };
}

/** First parent of the merge commit = the base state immediately BEFORE the fix. */
export async function parentOfCommit(ref: RepoRef, sha: string): Promise<string> {
  const commit = await gh<any>(`/repos/${ref.owner}/${ref.repo}/commits/${sha}`);
  const parent = commit.parents?.[0]?.sha;
  if (!parent) throw new Error(`Commit ${sha} has no parent (root commit?).`);
  return parent;
}

/** Files changed by a PR — used by the eval harness to compare file overlap. */
export async function fetchPRFiles(ref: RepoRef, prNumber: number): Promise<string[]> {
  const files = await gh<any[]>(
    `/repos/${ref.owner}/${ref.repo}/pulls/${prNumber}/files?per_page=100`,
  );
  return files.map((f) => f.filename);
}
