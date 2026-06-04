// OPTIONAL, user-controlled PR creation. Only runs with --open-pr AND a
// write-scoped GITHUB_TOKEN. Without a token this module never pushes anything.
//
// Flow (standard fork-based contribution):
//   1. identify the authenticated user
//   2. ensure a fork of the upstream repo exists
//   3. push the work branch to the fork
//   4. open a PR from fork:branch -> upstream default branch

import { config } from "./config.js";
import { git, run, log } from "./util.js";
import type { RepoRef } from "./github.js";
import type { Checkout } from "./repo.js";

const API = "https://api.github.com";

function authHeaders(): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "go-issue-agent",
    "X-GitHub-Api-Version": "2022-11-28",
    Authorization: `Bearer ${config.GITHUB_TOKEN}`,
  };
}

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && res.status !== 202) {
    throw new Error(`GitHub ${method} ${path} -> ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return res.json().catch(() => ({})) as Promise<T>;
}

export async function maybeOpenPR(
  ref: RepoRef,
  co: Checkout,
  title: string,
  prBody: string,
): Promise<string> {
  if (!config.GITHUB_TOKEN) {
    throw new Error("no GITHUB_TOKEN — cannot open a PR (safe local mode).");
  }

  // 1. Who are we?
  const user = await api<{ login: string }>("GET", "/user");
  const me = user.login;

  // 2. Ensure a fork exists (idempotent; 202 if it kicks off a new fork).
  await api("POST", `/repos/${ref.owner}/${ref.repo}/forks`).catch(() => {});
  // Give a brand-new fork a moment to materialise.
  await new Promise((r) => setTimeout(r, 3000));

  // 3. Push the branch to the fork using token auth (not persisted to disk).
  const pushUrl = `https://x-access-token:${config.GITHUB_TOKEN}@github.com/${me}/${ref.repo}.git`;
  const push = await run("git", ["push", "--force", pushUrl, `${co.branch}:${co.branch}`], {
    cwd: co.dir,
    timeoutMs: 120_000,
  });
  if (push.code !== 0) throw new Error(`git push to fork failed: ${push.stderr}`);

  // 4. Determine upstream default branch and open the PR.
  const upstream = await api<{ default_branch: string }>("GET", `/repos/${ref.owner}/${ref.repo}`);
  const bodyText = prBody.replace(/^TITLE:.*$/m, "").replace(/^---\s*$/m, "").trim();

  const pr = await api<{ html_url: string }>("POST", `/repos/${ref.owner}/${ref.repo}/pulls`, {
    title,
    head: `${me}:${co.branch}`,
    base: upstream.default_branch,
    body: bodyText,
    maintainer_can_modify: true,
    draft: true,
  });

  log(`  PR opened by @${me} against ${ref.owner}/${ref.repo}:${upstream.default_branch}`, "gray");
  return pr.html_url;
}
