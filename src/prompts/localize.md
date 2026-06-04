## Stage: LOCALIZE — find the right files and the root cause

Goal: figure out *where* in the codebase this issue must be fixed and *why*,
before any code is written. This stage is read-only — do NOT edit any files.

### Method (in order)
1. **Read the project's conventions.** Look for `CONTRIBUTING*`, `AGENTS.md`,
   `*.md` docs, and any `Makefile`/CI config to learn how the project is built,
   tested, and styled.
2. **Reproduce the issue mentally.** From the issue text, identify the user-facing
   behaviour and the public API / command involved.
3. **Cast a wide net, then narrow.** Use Grep for the symbols, error strings,
   flags, or function names mentioned in the issue. Glob for the relevant package.
   Read the top candidate files to confirm the code path.
4. **Locate the tests.** Find the `_test.go` file(s) that cover the affected code,
   so the next stages know where to add a regression test.

### Output (your final message — markdown)
Produce a "Localization Report" with exactly these sections:

```
## Root cause
<1-3 sentences: the precise reason the buggy/missing behaviour happens, citing
the file:line or function where it originates.>

## Files to change
- `path/to/file.go` — <what changes here and why>
- `path/to/file_test.go` — <regression test to add/extend>

## Relevant context
<key functions, types, or call paths the implementer must respect; existing
patterns/conventions to follow.>

## How to validate
<the exact go test package path(s) and any build/lint command the project uses.>
```

Be specific and cite real paths you confirmed by reading the code. Do not speculate
about files you did not open.
