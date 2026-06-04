// Small shared helpers: process execution, logging, filesystem.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";

const execFileAsync = promisify(execFile);

export interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

/** Run a command, capturing output. Never throws on non-zero exit — returns the code. */
export async function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
): Promise<ExecResult> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd: opts.cwd,
      env: opts.env ?? process.env,
      timeout: opts.timeoutMs ?? 300_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { stdout, stderr, code: 0 };
  } catch (err: any) {
    return {
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? String(err.message ?? err),
      code: typeof err.code === "number" ? err.code : 1,
    };
  }
}

/** Run git in a repo and return trimmed stdout; throws on failure. */
export async function git(cwd: string, ...args: string[]): Promise<string> {
  const r = await run("git", args, { cwd });
  if (r.code !== 0) {
    throw new Error(`git ${args.join(" ")} failed:\n${r.stderr || r.stdout}`);
  }
  return r.stdout.trim();
}

export function ensureDir(path: string): void {
  mkdirSync(path, { recursive: true });
}

const COLORS: Record<string, string> = {
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
  bold: "\x1b[1m",
};

export function log(msg: string, color?: keyof typeof COLORS): void {
  const c = color ? COLORS[color] : "";
  const reset = color ? "\x1b[0m" : "";
  process.stderr.write(`${c}${msg}${reset}\n`);
}

export function stage(name: string, msg: string): void {
  log(`\n${COLORS.bold}${COLORS.cyan}▶ ${name}${"\x1b[0m"}  ${msg}`);
}
