// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/** Runs the visual tests in the Playwright container, so the screenshots are the same on every computer (ADR-019). */
import { spawnSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** What the container gets to see. Secrets (`.env`) and the real results (`data/`) are not part of it. */
const READ_ONLY_PATHS = ['dist', 'node_modules', 'src', 'package.json', 'tsconfig.json', 'playwright.config.ts'] as const;
const ENGINES = ['podman', 'docker'] as const;

/** Container programs that can run the tests. */
export type Engine = (typeof ENGINES)[number];
/** Starts a program and returns its exit code; `undefined` if it cannot be started. */
export type Run = (command: string, args: readonly string[], quiet?: boolean) => number | undefined;

/** Options of {@link runVisualTests}. */
export interface VisualTestOptions {
  /** Project directory. */
  root: string;
  /** Arguments for Playwright, for example `--update-snapshots=all`. */
  args?: readonly string[];
  run?: Run;
  /** User and group id for the files that the tests write; only needed by Docker on Linux. */
  user?: string;
}

/** Starts a program with the terminal of this process. */
export const runProcess: Run = (command, args, quiet = false) => spawnSync(command, args, { stdio: quiet ? 'ignore' : 'inherit' }).status ?? undefined;

/**
 * Name of the container image. It has to fit the installed Playwright version, because each version needs its own browser.
 * @param version exact version of `@playwright/test`
 */
export function visualTestImage(version: string): string {
  return `mcr.microsoft.com/playwright:v${version}-noble`;
}

/**
 * Arguments of `podman run` or `docker run`. The container has no network, and only the tests and reports are writable.
 * @param options project directory, Playwright arguments and user
 * @param engine container program
 * @param version Playwright version
 */
export function containerArgs(options: Pick<VisualTestOptions, 'root' | 'args' | 'user'>, engine: Engine, version: string): string[] {
  const { root, args = [], user } = options;
  return [
    'run', '--rm', '--init', '--ipc=host', '--network=none',
    // Podman maps its root user to the user of the computer, Docker does not.
    ...(engine === 'docker' && user ? ['--user', user] : []),
    '--env', 'COCKPIT_VISUAL_TESTS=1', '--env', 'HOME=/tmp',
    ...READ_ONLY_PATHS.flatMap((path) => ['--volume', `${join(root, path)}:/work/${path}:ro`]),
    '--volume', `${join(root, 'tests')}:/work/tests`, '--volume', `${join(root, 'reports')}:/work/reports`,
    '--workdir', '/work', visualTestImage(version), 'node', 'node_modules/@playwright/test/cli.js', 'test', ...args,
  ];
}

/**
 * Runs the visual tests with the first container program that works.
 * @param options see {@link VisualTestOptions}
 * @returns exit code of the tests
 * @throws Error if neither Podman nor Docker is running
 */
export async function runVisualTests(options: VisualTestOptions): Promise<number> {
  const run = options.run ?? runProcess;
  // `info` also fails if the program is installed but its virtual machine is stopped.
  const engine = ENGINES.find((name) => run(name, ['info'], true) === 0);
  if (!engine) throw new Error('The visual tests need Podman or Docker. Start one of them, for example with "podman machine start".');
  const { version } = JSON.parse(await readFile(join(options.root, 'node_modules/@playwright/test/package.json'), 'utf8')) as { version: string };
  await mkdir(join(options.root, 'reports'), { recursive: true });
  return run(engine, containerArgs(options, engine, version)) ?? 1;
}
