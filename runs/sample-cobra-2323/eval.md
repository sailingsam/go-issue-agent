## spf13/cobra#2323 vs real PR #2325
> Trivial: change minUsagePadding from var to const in command.go.

- **Validation**: PASS ✅ (build/test/gofmt/vet green)
- **PR title**: refactor(command): make minUsagePadding a constant
- **Files (agent)**: command.go, command_test.go
- **Files (real PR)**: command.go
- **File overlap (Jaccard)**: 50%
  - matched: command.go
  - only agent: command_test.go
  - only real PR: —
- **Artifacts**: runs/sample-cobra-2323
