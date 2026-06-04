# go-issue-agent

An **agentic AI contributor** for open-source Go projects. Point it at a GitHub
issue from an approved repo (e.g. [`spf13/cobra`](https://github.com/spf13/cobra))
and it inspects the repository, understands the issue, localizes the right files,
plans a fix, **edits the code, runs Go's own build/test/format/vet checks**, and
emits a ready-to-review **branch + patch + PR title/body**.

It is a small, deterministic **framework around** the Claude Agent SDK — not a
one-shot prompt. The orchestrator is plain control flow; the model does the
engineering; Go's toolchain is the source of truth on correctness.

---

## Why it's built this way

The orchestrator runs explicit stages and writes **one artifact per stage**. Those
artifacts map 1:1 to the way the assignment says it will be graded:

| Grading criterion | Stage | Artifact in `runs/<issue>/` |
|---|---|---|
| Identifies the right files | LOCALIZE | `localization.md` |
| Produces relevant code changes | IMPLEMENT / EMIT | `changes.patch` |
| Follows project conventions | VALIDATE | `gofmt`/`go vet` clean + style read in localize |
| Runs appropriate validation | VALIDATE | `validation.log` (`go build`/`go test`) |
| Generates a reasonable PR summary | SUMMARIZE | `pr.md` |

### The key design decision: operate on the *pre-fix* repo state

Reviewers validate against issues that **already have merged PRs**. If the agent
ran on `HEAD`, the fix would already be present and the run would prove nothing.
So `go-issue-agent` checks out the repo state **immediately before the fix landed**
— the first parent of the closing PR's merge commit — and records the resolved SHA
in `run.json`. Everything happens against that pristine base.

---

## Architecture

```
solve <issue-url>
   │
   ▼  (deterministic orchestrator — src/orchestrator.ts, zero LLM logic)
 0 INGEST     fetch issue + comments (GitHub REST)         → issue.json / issue.md
 1 CHECKOUT   clone repo, resolve PRE-FIX base, branch     → base SHA recorded
 2 LOCALIZE   agent explores (Grep/Glob/Read)              → localization.md
 3 PLAN       agent designs the minimal fix                → plan.md
 4 IMPLEMENT  agent edits code + adds a regression test    → working tree
 5 VALIDATE   go build/test + gofmt + vet  ── fail? ──┐    → validation.log
              feed failures back to the agent  ◄──────┘ (bounded retries)
 6 EMIT       git diff vs base                             → changes.patch
 7 SUMMARIZE  agent writes PR title + body                 → pr.md
 8 OPEN-PR    [optional] push fork + open real PR          → pr-url.txt
```

- **Agent** (`src/agent.ts`): a thin wrapper over the Claude Agent SDK `query()`
  loop using its built-in `Read/Edit/Write/Bash/Glob/Grep` tools, run fully
  autonomously against the cloned repo. Read-only stages get read tools only.
- **Validation** (`src/validate.ts`) is **deterministic and authoritative** — our
  code runs the Go toolchain and decides pass/fail; the model only *fixes* code in
  response. Validation never depends on the model remembering to test.
- **Stage prompts** (`src/prompts/*.md`) are short, readable, and distilled from a
  larger internal skills library, retargeted at Go issue-fixing.

---

## Setup

Requirements: **Node ≥ 20**, **Go ≥ 1.21**, **git**. (No `gh` CLI needed.)

```bash
npm install
cp .env.example .env   # optional — see auth below
```

### Auth (pick one)
The agent runs on the Claude Agent SDK, which shares auth with Claude Code:
1. **Already logged into Claude Code?** Nothing to do — it reuses that session.
2. **Otherwise** set `ANTHROPIC_API_KEY` in `.env`.

GitHub access is **optional**: reading public issues/PRs and cloning needs no
token. Set `GITHUB_TOKEN` only to raise rate limits or to use `--open-pr`.

---

## Usage

```bash
# Solve an issue (auto-resolves the pre-fix base from the closing PR)
npm run solve -- https://github.com/spf13/cobra/issues/2257

# Equivalent shorthand
npm run solve -- spf13/cobra#2257

# Pin the base explicitly (recommended for reproducible grading)
npm run solve -- spf13/cobra#2257 --base-pr 2356
npm run solve -- spf13/cobra#2257 --base-ref f2878bab8c96

# Show each agent tool call
npm run solve -- spf13/cobra#2257 --trace

# Go one step further and open a real PR (needs write-scoped GITHUB_TOKEN)
npm run solve -- spf13/cobra#2257 --open-pr
```

Outputs land in `runs/<owner>-<repo>-<number>/`:
`issue.md`, `localization.md`, `plan.md`, `implementation.md`, `validation.log`,
`changes.patch`, `pr.md`, `run.json`.

### Options
| Flag | Meaning |
|---|---|
| `--base-ref <sha>` | Use this commit as the pre-fix base (highest precedence) |
| `--base-pr <n>` | Use the parent of PR #n's merge commit as the base |
| `--interactive`, `-i` | Pause after PLAN to approve / revise / abort before any code is written |
| `--open-pr` | Push a fork branch and open a real PR (needs write token) |
| `--trace` | Print each agent tool call |

### Autonomous by default, interactive on request
By default the pipeline runs end-to-end with no human in the loop (so reviewers can
run it unattended); the plan is still saved to `plan.md`. With `--interactive` it
pauses after PLAN and shows the plan: press **Enter/y** to implement, **n** to abort
(artifacts kept, no code changed), or type **feedback** to have the plan revised and
shown again. Falls back to autonomous if there is no TTY.

```bash
npm run solve -- spf13/cobra#2257 --interactive
```

---

## Evaluation harness

`npm run eval` reproduces the reviewers' own method: for each case in
`eval/cases.json` it derives the pre-fix base from the known closing PR, runs the
agent, and compares the result against the **real merged PR** — file overlap,
validation status, and PR summary — writing `runs/EVAL_REPORT.md`.

```bash
npm run eval                      # all cases
npm run eval -- spf13/cobra#2257  # one case
```

Committed sample runs live in `runs/sample-cobra-2257/` and `runs/sample-cobra-2323/`,
and a combined [`EVAL_REPORT.md`](./EVAL_REPORT.md) summarises both — so the output
is reviewable without spending any tokens.

### Sample result (cobra#2257 vs accepted PR #2356)
- **Files**: identical set to the real PR — `completions.go`, `completions_test.go` (100% overlap).
- **Fix**: caps the slice (`finalArgs[:len:len]`) so `append(..., "--")` can't mutate
  the caller's `os.Args` backing array — the same root cause and fix class as the merged PR.
- **Validation**: `go build` / `go test` / `gofmt` / `go vet` all green.
- **Regression test is confirmed discriminating** — verified by hand that the added
  `TestCompletionDoesNotModifyArgs` **fails on the pre-fix base** `f2878ba`
  (`completion modified args: expected "x", got "--"`) and **passes after the fix**.
  A test that only passes on the final tree would be vacuous; this one provably
  reproduces the bug. See `runs/sample-cobra-2257/REGRESSION_PROOF.txt`.

A second sample (`cobra#2323`, var→const) is also committed: its required change is
identical to the accepted PR, and the agent additionally added a passing regression
test. Full comparison in [`EVAL_REPORT.md`](./EVAL_REPORT.md).

---

## Approved-repo scope & limitations

- Demonstrated on **cobra**; the system is repo-agnostic across the approved Go
  projects (it relies only on `go`, `git`, and the issue text).
- Best on **small/medium, well-scoped issues** (bug fixes, focused behaviour
  changes) — exactly what the assignment asks for. It deliberately avoids large
  refactors and architectural changes.
- Auto base-resolution is best-effort; pass `--base-pr`/`--base-ref` for certainty.
- Opening a real PR is off by default and only ever happens with an explicit
  `--open-pr` flag *and* a write-scoped token.

## Project layout
```
src/
  solve.ts          CLI entry
  orchestrator.ts   deterministic stage sequencer + retry loop
  agent.ts          Claude Agent SDK wrapper
  github.ts         GitHub REST client (issues, closing PR, base commit)
  baseref.ts        pre-fix base resolution
  ingest.ts         issue → agent context
  repo.ts           clone / checkout / diff
  validate.ts       authoritative Go build/test/gofmt/vet
  openpr.ts         optional fork-push + PR creation
  prompts/          per-stage system prompts
eval/
  run.ts            agent-vs-real-PR comparison
  cases.json        known cobra issues with merged PRs
```
