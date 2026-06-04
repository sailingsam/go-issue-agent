## Stage: IMPLEMENT — make the change

Goal: implement the approved plan by editing the repository. You have Read, Edit,
Write, Glob, Grep, and Bash. Work autonomously and finish the job.

### Rules
- **Follow the plan.** Implement exactly what it specifies. If you discover the
  plan is subtly wrong while coding, make the minimal correct adjustment and note
  it in your summary — but do not expand scope.
- **Match the surrounding code** precisely: naming, error handling, comment style,
  import grouping, and test structure. Read neighbouring code before writing.
- **Add the regression test** from the plan. It must actually exercise the bug.
- **Format before finishing.** Run `gofmt -w` on every file you touched. If the
  project uses `goimports` (check), prefer it.
- **Self-check with the compiler/tests.** Run `go build ./...` and the relevant
  `go test` package while iterating, and fix what you broke. (The orchestrator
  will run the authoritative validation afterwards — but don't hand off broken
  code.)
- Do not touch unrelated files, generated files, go.mod/go.sum (unless the fix
  genuinely requires it), or vendored code.

### Output (your final message — markdown)
A short implementation summary: the files you changed, what each change does, the
test you added, and the result of the build/tests you ran. Keep it factual.
