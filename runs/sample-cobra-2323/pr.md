TITLE: refactor(command): make minUsagePadding a constant

---

## Summary
`minUsagePadding` was declared as a package-level `var` even though its value (`25`) is immutable and never reassigned at runtime. This change converts it to a `const`, matching its sibling padding values (`minCommandPathPadding` and `minNamePadding`) which are already constants. There is no behavioural change — this is purely a clarity and safety improvement.

## Root cause
The value was originally declared with `var` despite being a fixed configuration value, leaving it open to accidental runtime modification and inconsistent with the neighbouring padding constants.

## Changes
- `command.go`: Change `var minUsagePadding = 25` to `const minUsagePadding = 25`. The declaration remains untyped to preserve assignability in `UsagePadding()`'s `int` return, mirroring the sibling constants.
- `command_test.go`: Add a regression test `TestUsagePadding` that creates a parentless command and asserts `UsagePadding()` returns `minUsagePadding`, locking in the documented value and covering the parentless branch.

## Testing
The following were run and all passed:
- `go build ./...` — builds cleanly.
- `go test .` — full package suite passes (`ok github.com/spf13/cobra`), including the new `TestUsagePadding` regression test.
- `gofmt -l command.go command_test.go` — no output (both files formatted).
- `go vet .` — clean.

Fixes #2323