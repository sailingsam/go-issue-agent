TITLE: fix(completions): avoid mutating shared args slice when probing for `--`

---

## Summary
During shell completion, cobra appended `"--"` to the user's argument slice to probe whether an extra argument would be parsed as a flag terminator. Because that slice still aliased the backing array cobra was handed (which aliases `os.Args` in real use), the `append` wrote `"--"` into a live slot, overwriting a real argument. This change forces `append` to allocate a fresh backing array so the probe no longer mutates the caller's slice or `os.Args`.

## Root cause
`append(finalArgs, "--")` reused spare capacity in a sub-slice that aliased the original (and ultimately `os.Args`) backing array, so the appended `"--"` clobbered the next real argument instead of landing in throwaway storage.

## Changes
- `completions.go`: in `getCompletions()`, change the throwaway flag-probe to `append(finalArgs[:len(finalArgs):len(finalArgs)], "--")`. The three-index slice expression caps capacity at the length, forcing `append` to allocate a new array; `finalArgs` is left intact for the subsequent real `ParseFlags(finalArgs)`, and the `newArgCount`/`flagCompletion` logic is unchanged.
- `completions_test.go`: add `TestCompletionDoesNotModifyArgs`, a regression test that drives completion via `SetArgs`/`ExecuteC` while holding a reference to the input slice, then asserts the real argument (`args[1]`) was not overwritten with `"--"`.

## Testing
- `go build ./...` — clean.
- `go test .` — passes (`ok github.com/spf13/cobra`), including the new `TestCompletionDoesNotModifyArgs`, which fails before the one-line fix and passes after.
- `gofmt -l completions.go completions_test.go` — no output.
- `go vet .` — clean.

Fixes #2257