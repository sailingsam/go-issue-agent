## spf13/cobra#2257 vs real PR #2356
> Completions modify os.Args — slice-aliasing bug in completions.go; fix + regression test.

- **Validation**: PASS ✅ (build/test/gofmt/vet green)
- **PR title**: fix(completions): avoid mutating shared args slice when probing for `--`
- **Files (agent)**: completions.go, completions_test.go
- **Files (real PR)**: completions.go, completions_test.go
- **File overlap (Jaccard)**: 100%
  - matched: completions.go, completions_test.go
  - only agent: —
  - only real PR: —
- **Artifacts**: runs/sample-cobra-2257
