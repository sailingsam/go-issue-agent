## Approach
In `getCompletions()` the throwaway "extra-arg" probe parses `append(finalArgs, "--")`. Because `finalArgs` is a sub-slice that still aliases the slice cobra was handed for `__complete` (which itself aliases `os.Args` in real use), the `append` writes `"--"` into the shared backing array's next slot, clobbering a real argument. The fix is to force `append` to allocate a fresh array by using a full three-index slice expression so neither `finalArgs` nor `os.Args` is mutated, while the probe still parses exactly `finalArgs` followed by `"--"`.

## Changes
1. `completions.go` — line 369. Change:
   ```go
   _ = finalCmd.ParseFlags(append(finalArgs, "--"))
   ```
   to:
   ```go
   _ = finalCmd.ParseFlags(append(finalArgs[:len(finalArgs):len(finalArgs)], "--"))
   ```
   The three-index expression `finalArgs[:len(finalArgs):len(finalArgs)]` caps the slice at its length, so `append` must allocate a new backing array; the trailing `"--"` lands there instead of in the shared array. `finalArgs` stays intact for the real `ParseFlags(finalArgs)` on line 373, and `newArgCount` vs `realArgCount` comparison behaviour is unchanged. The intentional `_ =` discard of the parse error stays.

2. `completions_test.go` — add `TestCompletionDoesNotModifyArgs`, modeled on `TestValidArgsCompletionInGo` (line 322) but driving args explicitly so a reference to the input slice is retained:
   - Build `rootCmd := &Command{Use: "root", TraverseChildren: true, ValidArgsFunction: func(cmd *Command, args []string, toComplete string) ([]Completion, ShellCompDirective) { return nil, ShellCompDirectiveDefault }}`.
   - Construct `args := []string{ShellCompRequestCmd, "x"}` and hold the reference. Wire output via `buf := new(bytes.Buffer); rootCmd.SetOut(buf); rootCmd.SetErr(buf); rootCmd.SetArgs(args)`, then call `rootCmd.ExecuteC()` (mirroring what `executeCommand` does internally, but keeping `args`). Fail on a non-nil error.
   - Assert `args[1] == "x"` (i.e. the real argument was not overwritten with `"--"`). This reproduces the issue path: `toComplete="x"`, `trimmedArgs=args[1:][:0]`, and the un-fixed `append` writes `"--"` into `args[1]`.

## Risks / edge cases
- The repro depends on holding a direct reference to the `args` slice (the standard variadic `executeCommand` helper copies its arguments into a fresh slice, so it would not expose the mutation reliably). Use `SetArgs`/`ExecuteC` directly in the test as described.
- `ValidArgsFunction`'s in-package return type is `[]Completion` (alias of `[]string`); match the file's existing signatures, not the `cobra.`-qualified form from the issue snippet.
- Behaviour-preserving: only the backing-array aliasing is removed. `newArgCount`/`flagCompletion` logic, the second `ParseFlags(finalArgs)`, and `checkIfFlagCompletion`'s possibly-resliced `finalArgs` are all unaffected.
- No exported API changes.

## Validation
- `go test . -run TestCompletionDoesNotModifyArgs -v` (fails before the one-line change, passes after).
- `go test ./... -run Completion` and full `go test ./...`.
- `gofmt -l completions.go completions_test.go` (expect no output) and `go vet ./...`.
- `make test` (and `make lint` if golangci-lint is available) to match CI.