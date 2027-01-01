// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { PUBLIC_TOKEN_VARIABLES, tokenVariable } from '../core/tokens';
import type { Platform } from '../core/types';
import { DataError } from '../core/errors';
import { ConfigError, parseConfigText } from '../core/validate';
import { isEntryPoint } from './entry';
import { runEvaluation } from './evaluate';
import { withKeychainTokens } from './keychain';
import type { TokenName } from './keychain';
import { ProgressReporter, processTerminal } from './reporter';

const USAGE = 'Usage: evaluate [--config file] [--repos file] [--out dir] [--only id,id] [--variant default|all|<id>] [--parallel n] [--timeout seconds] [--quiet]';

/** Options that take a value. */
const OPTIONS = new Set(['config', 'repos', 'out', 'only', 'variant', 'parallel', 'timeout']);

/** Wrong command line arguments; only the message is shown, without a stack trace. */
export class UsageError extends Error {}

/**
 * Parses `--key value` arguments and the flag `--quiet`.
 * @param argv arguments without node and script
 * @throws Error with the usage text for anything else
 */
export function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--quiet') {
      out.quiet = 'true';
      continue;
    }
    const value = argv[++i];
    if (!key?.startsWith('--') || !OPTIONS.has(key.slice(2)) || value === undefined) throw new UsageError(`${USAGE}  (got "${key ?? ''}")`);
    out[key.slice(2)] = value;
  }
  return out;
}

/**
 * The value of `--parallel`.
 * @param value argument text, if given
 * @throws Error unless it is a whole number from 1 on
 */
export function parseParallel(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(value)) throw new UsageError(`${USAGE}  (--parallel needs a number from 1 on, got "${value}")`);
  return Number(value);
}

/**
 * Finds which tokens of the public hosts `repos.json` needs, so the Keychain is only read for hosts in use. Tokens of
 * other hosts come from the environment only. Invalid files are left to the validation in `runEvaluation`.
 * @param reposPath path of repos.json
 */
export async function neededTokens(reposPath: string): Promise<TokenName[]> {
  try {
    const data = parseConfigText(await readFile(reposPath, 'utf8'), reposPath) as { repos?: { platform?: Platform; baseUrl?: string }[] };
    const used = new Set((data.repos ?? []).map((r) => tokenVariable(r.platform ?? 'github', r.baseUrl)));
    return PUBLIC_TOKEN_VARIABLES.filter((name) => used.has(name));
  } catch {
    return [...PUBLIC_TOKEN_VARIABLES];
  }
}

/**
 * The value of `--timeout`, the time limit of one API request.
 * @param value seconds, if given
 * @returns the limit in ms
 * @throws UsageError unless it is a whole number of seconds from 1 to 3600
 */
export function parseTimeout(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(value) || Number(value) > 3600) throw new UsageError(`${USAGE}  (--timeout needs seconds from 1 to 3600, got "${value}")`);
  return Number(value) * 1000;
}

/**
 * CLI entry: `npm run evaluate -- --config config/config.json --repos config/repos.json --out data`.
 * Errors are printed and set the exit code; they are not thrown. A run in which no project could be read counts as failed.
 * @param argv arguments without node and script
 */
export async function main(argv: string[] = process.argv.slice(2)): Promise<void> {
  let reporter: ProgressReporter | undefined;
  let timer: NodeJS.Timeout | undefined;
  const warn = console.warn;
  try {
    const args = parseArgs(argv);
    const concurrency = parseParallel(args.parallel);
    const timeoutMs = parseTimeout(args.timeout);
    const reposPath = args.repos ?? 'config/repos.json';
    if (!args.quiet) reporter = new ProgressReporter(processTerminal(process.stdout, process.env));
    const log = (m: string): void => (reporter ? reporter.log(m) : console.log(m));
    // Environment variables (CI, .env) win; missing tokens are read from the macOS Keychain.
    const env = await withKeychainTokens(process.env, await neededTokens(reposPath), log);
    const only = args.only ? args.only.split(',').map((x) => x.trim()).filter(Boolean) : undefined;
    if (reporter) {
      // Library warnings would break the redrawn view, so they go through the reporter.
      console.warn = (...parts: unknown[]) => log(parts.map(String).join(' '));
      timer = setInterval(() => reporter?.tick(), 1000);
    }
    let evaluated = 0;
    let unreadable = 0;
    const index = await runEvaluation({
      configPath: args.config ?? 'config/config.json', reposPath, outDir: args.out ?? 'data', env, log, onlyProjects: only, variant: args.variant, concurrency, timeoutMs,
      onResult: (r) => {
        evaluated++;
        if (r.error !== undefined) unreadable++;
      },
      ...(reporter ? { onEvent: (e) => reporter?.handle(e) } : {}),
    });
    if (reporter) reporter.finish();
    else console.log(`Evaluated ${index.projects.length} project(s).`);
    if (evaluated > 0 && unreadable === evaluated) {
      console.error('No project could be read. The reason is stored with each project.');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(e instanceof ConfigError || e instanceof UsageError || e instanceof DataError ? e.message : e);
    process.exitCode = 1;
  } finally {
    clearInterval(timer);
    console.warn = warn;
  }
}

if (isEntryPoint(import.meta.url)) void main();
