## Approach
Convert `minUsagePadding` from a package-level `var` to a `const`, matching its sibling padding values (`minCommandPathPadding`, `minNamePadding`) which are already constants. The value is read-only (used only in `UsagePadding()`), never reassigned anywhere in the repo, so this is a pure clarity/safety change with no behavioural impact. A small regression test asserts `UsagePadding()` returns the expected minimum for a parentless command.

## Changes
1. `command.go` — change line 560 from `var minUsagePadding = 25` to `const minUsagePadding = 25`. No other edits; surrounding blank lines stay as-is, so the declaration mirrors `const minCommandPathPadding = 11` (line 570) and `const minNamePadding = 11` (line 580).
2. `command_test.go` — add a regression test `TestUsagePadding` that creates a parentless command (`c := &Command{Use: "root"}`) and asserts `c.UsagePadding() == 25` (the `minUsagePadding` minimum). Follow the existing table-less style used by simpler tests in the file; use the standard `t.Errorf("expected %d, got %d", ...)` pattern. This guards the constant's value and the parentless branch of `UsagePadding()`. (This test passes both before and after the `var`→`const` change since behaviour is unchanged; it primarily locks in the documented value and fills the current test gap.)

## Risks / edge cases
- Backward compatible: `minUsagePadding` is unexported, so no public API change. Converting `var`→`const` is safe only because it is never assigned to elsewhere (confirmed: it appears only on line 560 and the read at 564–565).
- Constant must remain untyped (`const minUsagePadding = 25`, no explicit type) to exactly match the sibling constants and preserve assignability in `UsagePadding()`'s `int` return.
- Do not change the identifier name or value `25`.

## Validation
- `go build ./...`
- `go test ./... -run TestUsagePadding` (new test), then `go test ./...` (full suite)
- `gofmt -l command.go command_test.go` (expect no output)
- `go vet ./...`