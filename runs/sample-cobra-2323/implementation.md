All checks pass. Here's the implementation summary.

## Implementation Summary

### Files changed

1. **`command.go`** (line 560) — Changed the package-level variable to a constant:
   ```go
   // before
   var minUsagePadding = 25
   // after
   const minUsagePadding = 25
   ```
   The declaration now mirrors its siblings `const minCommandPathPadding = 11` (line 570) and `const minNamePadding = 11` (line 580). It remains untyped to preserve assignability in `UsagePadding()`'s `int` return. No other edits; the value `25` and identifier name are unchanged.

2. **`command_test.go`** — Added a regression test after `TestUsageWithGroup`:
   ```go
   func TestUsagePadding(t *testing.T) {
       c := &Command{Use: "root"}
       if got := c.UsagePadding(); got != minUsagePadding {
           t.Errorf("expected %d, got %d", minUsagePadding, got)
       }
   }
   ```
   It creates a parentless command and asserts `UsagePadding()` returns the `minUsagePadding` minimum, locking in the documented value and covering the `c.parent == nil` branch of `UsagePadding()` (a prior test gap). It compares against the `minUsagePadding` identifier so the test follows the constant rather than hard-coding a duplicate literal.

### Validation results
- `gofmt -l command.go command_test.go` — no output (clean).
- `go build ./...` — passed.
- `go test ./... -run TestUsagePadding` — `ok`.
- `go test ./...` — full suite `ok` (both `cobra` and `cobra/doc` packages).
- `go vet ./...` — no issues.

The change is backward compatible: `minUsagePadding` is unexported and never reassigned anywhere in the repo, so the `var`→`const` conversion is purely a clarity/safety improvement with no behavioural impact.