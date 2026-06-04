All green. Implementation complete.

## Implementation Summary

### Files changed

**`completions.go`** (1 line, in `getCompletions()`)
- Changed the throwaway extra-arg probe from `finalCmd.ParseFlags(append(finalArgs, "--"))` to `finalCmd.ParseFlags(append(finalArgs[:len(finalArgs):len(finalArgs)], "--"))`.
- The three-index slice expression caps the slice's capacity at its length, forcing `append` to allocate a fresh backing array. The trailing `"--"` now lands in that new array instead of clobbering the next slot of the slice cobra was handed (which aliases `os.Args` in real use). `finalArgs` is left intact for the real `ParseFlags(finalArgs)` two lines below, and the `newArgCount`/`realArgCount` comparison is unchanged. The intentional `_ =` error discard is preserved.

**`completions_test.go`** (added `TestCompletionDoesNotModifyArgs`)
- Builds a `root` command with `TraverseChildren: true` and a `ValidArgsFunction` returning `ShellCompDirectiveDefault`.
- Holds a direct reference to `args := []string{ShellCompRequestCmd, "x"}`, wires output via `SetOut`/`SetErr`, calls `SetArgs(args)` and `ExecuteC()` directly (rather than the `executeCommand` helper, which copies its variadic args and would hide the mutation).
- Asserts `args[1] == "x"` — i.e. the real argument was not overwritten with `"--"`.

### Validation
- **Regression confirmed**: with only the `completions.go` fix reverted, the new test fails with `completion modified args: expected "x", got "--"`. With the fix, it passes.
- `go build ./...` — ok
- `go test . -run TestCompletionDoesNotModifyArgs -v` — PASS
- `go test ./... -run Completion` — ok
- `go test ./...` (full suite) — ok
- `gofmt -l completions.go completions_test.go` — no output
- `go vet ./...` — clean

No exported API changes; the fix is purely behavior-preserving aside from removing the backing-array aliasing.