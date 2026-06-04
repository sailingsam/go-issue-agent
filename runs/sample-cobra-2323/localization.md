## Root cause

`minUsagePadding` is declared as a package-level `var` at `command.go:560` (`var minUsagePadding = 25`), even though it is an immutable configuration value used only as a read-only minimum in `Command.UsagePadding()` (`command.go:564-565`). Its two sibling padding values, `minCommandPathPadding` (`command.go:570`) and `minNamePadding` (`command.go:580`), are already declared as `const`, making `minUsagePadding` an inconsistent outlier that should be a compile-time constant.

## Files to change
- `command.go` — change line 560 from `var minUsagePadding = 25` to `const minUsagePadding = 25`. This is the only edit required; `minUsagePadding` is read only (never reassigned) in `UsagePadding()`, so converting it to a constant is purely a clarity/safety improvement with no behavioural impact.
- `command_test.go` — no functional change to test, but optionally a lightweight assertion that `UsagePadding()` returns the expected minimum (≥ 25) for a parentless command could be added. There is currently **no** existing `UsagePadding`/`minUsagePadding` test (confirmed via grep across `*_test.go`), so the safest validation is simply that the package still compiles and the full suite passes. No regression test is strictly necessary for a `var`→`const` change.

## Relevant context
- `minUsagePadding` is consumed solely in `Command.UsagePadding()` (`command.go:562-568`), which returns the max of the minimum padding and the parent's `commandsMaxUseLen`. The value never appears on the left-hand side of an assignment anywhere in the repo (verified by grep, including `*_test.go`), so `const` is safe.
- Follow the existing style of the adjacent constants exactly: `const minCommandPathPadding = 11` (line 570) and `const minNamePadding = 11` (line 580). The new declaration should mirror these — a bare untyped constant on its own line, preserving the surrounding blank lines.
- Keep the value `25` and the identifier name unchanged; the issue explicitly states this is backward compatible with no functional impact.

## How to validate
- Build: `go build ./...`
- Test: `go test ./...` (the root package `github.com/spf13/cobra` contains `command.go` and `command_test.go`).
- Lint/format (per the project's `Makefile`/CI): `gofmt -l command.go` (expect no output) and, if available, `make lint` / `golangci-lint run`.