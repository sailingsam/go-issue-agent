// Fetch a GitHub issue and render it into the context block the agent reads.

import { type IssueData } from "./github.js";

/** Render the issue as a compact markdown brief for the agent's prompt. */
export function renderIssue(issue: IssueData): string {
  const labels = issue.labels.length ? `\nLabels: ${issue.labels.join(", ")}` : "";
  const comments = issue.comments.length
    ? "\n\n## Discussion (comments)\n" +
      issue.comments
        .map((c, i) => `### Comment ${i + 1} — @${c.author}\n${c.body}`)
        .join("\n\n")
    : "";

  return `# Issue ${issue.owner}/${issue.repo}#${issue.number}: ${issue.title}
State: ${issue.state}${labels}
URL: ${issue.url}

## Description
${issue.body || "(no description)"}${comments}`;
}
