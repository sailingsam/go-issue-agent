# Evaluation Report

Generated with `npm run eval`. For each case the harness derives the **pre-fix
base** from the known closing PR, runs the full agent pipeline against that
pristine state, and compares the result to the **real merged PR** — the same method
the assignment describes. Committed sample artifacts live in
`runs/sample-cobra-2257/` and `runs/sample-cobra-2323/`.

| Case | Validation | Files vs real PR | Result |
|---|---|---|---|
| [cobra#2257](https://github.com/spf13/cobra/issues/2257) vs [PR #2356](https://github.com/spf13/cobra/pull/2356) | PASS ✅ | 100% overlap | Same root cause + fix class; regression test **proven** to fail pre-fix |
| [cobra#2323](https://github.com/spf13/cobra/issues/2323) vs [PR #2325](https://github.com/spf13/cobra/pull/2325) | PASS ✅ | core change identical | Agent additionally added a valid regression test |

---

## cobra#2257 vs real PR #2356
*Completions modify os.Args — slice-aliasing bug in `completions.go`.*

- **Validation**: PASS ✅ (`go build` / `go test` / `gofmt` / `go vet` all green)
- **PR title**: `fix(completions): avoid mutating shared args slice when probing for "--"`
- **Files (agent)**: `completions.go`, `completions_test.go`
- **Files (real PR)**: `completions.go`, `completions_test.go`
- **File overlap (Jaccard)**: **100%**
- **Fix**: caps the slice — `append(finalArgs[:len(finalArgs):len(finalArgs)], "--")`
  — so the sentinel can't be written into the caller's `os.Args` backing array.
  Same root cause and fix class as the accepted PR (which copied at `trimmedArgs`).
- **Regression test**: confirmed **discriminating** — fails on the pre-fix base
  `f2878ba` (`completion modified args: expected "x", got "--"`) and passes after
  the fix. See `runs/sample-cobra-2257/REGRESSION_PROOF.txt`.

## cobra#2323 vs real PR #2325
*Make `minUsagePadding` a constant.*

- **Validation**: PASS ✅
- **PR title**: `refactor(command): make minUsagePadding a constant`
- **Files (agent)**: `command.go`, `command_test.go`
- **Files (real PR)**: `command.go`
- **File overlap (Jaccard)**: 50% — but the **required change is identical** to the
  real PR (`var minUsagePadding = 25` → `const minUsagePadding = 25`). The 50% is
  because the agent *additionally* added a `TestUsagePadding` regression test that
  the human PR omitted. Doing more (and still green), not doing it wrong.

---

### How to reproduce
```bash
npm run eval                      # both cases
npm run eval -- spf13/cobra#2257  # a single case
```
Each case pins its base via the known closing PR (`--base-pr`), so results are
reproducible. Exact numbers vary slightly run-to-run (the model is nondeterministic),
but file localization and validation outcomes are stable.
