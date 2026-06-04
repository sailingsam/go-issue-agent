// Deterministic Go validation — the AUTHORITY on whether a change is acceptable.
//
// The agent fixes code; THIS code judges it. Validation never depends on the model
// remembering to run tests. Results feed the orchestrator's bounded retry loop.

import { run } from "./util.js";
import type { Checkout } from "./repo.js";

export interface Check {
  name: string;
  command: string;
  ok: boolean;
  output: string;
}

export interface ValidationResult {
  ok: boolean;
  checks: Check[];
  /** Compact failure text to feed back to the agent on retry. */
  feedback: string;
}

/** Map changed .go files to the set of package directories to test. */
function packagesFor(files: string[]): string[] {
  const dirs = new Set<string>();
  for (const f of files) {
    if (!f.endsWith(".go")) continue;
    const slash = f.lastIndexOf("/");
    dirs.add(slash === -1 ? "." : f.slice(0, slash));
  }
  // Always at least the root module.
  if (dirs.size === 0) dirs.add(".");
  return [...dirs].map((d) => `./${d}`.replace("./.", "."));
}

async function check(co: Checkout, name: string, cmd: string[]): Promise<Check> {
  const r = await run(cmd[0], cmd.slice(1), { cwd: co.dir, timeoutMs: 300_000 });
  const output = `$ ${cmd.join(" ")}\n${(r.stdout + r.stderr).trim()}`.trim();
  return { name, command: cmd.join(" "), ok: r.code === 0, output };
}

export async function validate(co: Checkout, changed: string[]): Promise<ValidationResult> {
  const pkgs = packagesFor(changed);
  const goFiles = changed.filter((f) => f.endsWith(".go"));

  const checks: Check[] = [];

  // 1. Build the whole module — catches compile errors anywhere.
  checks.push(await check(co, "build", ["go", "build", "./..."]));

  // 2. Test the affected packages.
  for (const pkg of pkgs) {
    checks.push(await check(co, `test ${pkg}`, ["go", "test", pkg]));
  }

  // 3. gofmt — must report no unformatted files among those we touched.
  if (goFiles.length) {
    const fmt = await run("gofmt", ["-l", ...goFiles], { cwd: co.dir });
    const unformatted = fmt.stdout.trim();
    checks.push({
      name: "gofmt",
      command: `gofmt -l ${goFiles.join(" ")}`,
      ok: unformatted.length === 0,
      output: unformatted ? `unformatted files:\n${unformatted}` : "all touched files formatted",
    });
  }

  // 4. go vet on affected packages.
  for (const pkg of pkgs) {
    checks.push(await check(co, `vet ${pkg}`, ["go", "vet", pkg]));
  }

  const failed = checks.filter((c) => !c.ok);
  const feedback = failed.length
    ? "The following checks FAILED. Fix the code so they pass:\n\n" +
      failed.map((c) => `### ${c.name} (FAILED)\n${c.output}`).join("\n\n")
    : "";

  return { ok: failed.length === 0, checks, feedback };
}

/** Human-readable validation log written to validation.log. */
export function renderValidation(result: ValidationResult, attempt: number): string {
  const status = result.ok ? "PASS" : "FAIL";
  const head = `=== Validation (attempt ${attempt}) — ${status} ===\n`;
  return (
    head +
    result.checks
      .map((c) => `[${c.ok ? "PASS" : "FAIL"}] ${c.name}\n${c.output}\n`)
      .join("\n")
  );
}
