## Stage: PLAN — design the minimal correct fix

Goal: turn the localization report into a concrete, minimal implementation plan.
This stage is read-only — do NOT edit any files. You may Read/Grep to confirm
details, but keep it tight.

### Principles
- **Smallest change that fully fixes the issue.** No refactors, no drive-by
  cleanups, no scope creep. Maintainers reject sprawling PRs.
- **Fix the root cause**, not the symptom.
- **Always include a regression test** that fails before the change and passes
  after, following the project's existing test style.
- Respect public API stability — avoid breaking exported signatures unless the
  issue explicitly calls for it.

### Output (your final message — markdown)
```
## Approach
<2-4 sentences describing the fix at a high level.>

## Changes
1. `path/to/file.go` — <exactly what to change: the function, the line, the new
   logic. Be concrete enough that implementation is mechanical.>
2. `path/to/file_test.go` — <the regression test: what it sets up, what it asserts.>

## Risks / edge cases
<anything the implementer must be careful about; backward-compat concerns.>

## Validation
<the precise commands to run, e.g. `go test ./... -run TestXxx`, plus gofmt/vet.>
```
