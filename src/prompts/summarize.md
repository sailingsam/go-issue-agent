## Stage: SUMMARIZE — write the pull request

Goal: write a clear, maintainer-friendly PR title and body for the change that was
just implemented. This stage is read-only. You are given the issue, the plan, the
final diff, and the validation results in the prompt — base the summary on those.
You may Read files in the repo to add precision, but keep it focused.

### Output (your final message — markdown), EXACTLY this structure:
```
TITLE: <a concise, conventional-commit-style title, e.g.
"fix(completions): avoid mutating os.Args when inserting --">

---

## Summary
<2-4 sentences: what was broken and what this change does.>

## Root cause
<1-2 sentences on why the bug happened.>

## Changes
- <file>: <what changed>

## Testing
<the validation commands that were run and their outcome — e.g. tests pass,
gofmt/vet clean. Reference the regression test added.>

Fixes #<issue-number>
```

Write in the voice of a careful contributor. Be honest about scope — do not claim
tests or checks that were not actually run.
