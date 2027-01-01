// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/** Browser and build for the visual tests. The browser runs in a container, so it draws the same everywhere (ADR-019). */
import { spawn, spawnSync } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Port of the browser server, on this computer only. */
export const BROWSER_PORT = 5198;
const CONTAINER_NAME = 'cockpit-visual-tests';
const ENGINES = ['podman', 'docker'] as const;
/** Files that end up in the built app. */
const SOURCES = ['src', 'index.html', 'vite.config.ts', 'package-lock.json'] as const;

/** Container programs that can run the browser. */
export type Engine = (typeof ENGINES)[number];
/** Starts a program; replaced in the unit tests. */
export interface Runner {
  /** Runs a program without output and tells whether it succeeded. */
  succeeds: (command: string, args: readonly string[]) => boolean;
  /** Runs a program in this terminal until it ends and returns its exit code. */
  foreground: (command: string, args: readonly string[]) => Promise<number>;
}

/** Runs real programs. */
export const processRunner: Runner = {
  succeeds: (command, args) => spawnSync(command, args, { stdio: 'ignore' }).status === 0,
  foreground: (command, args) => new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => child.kill(signal));
    child.once('error', fail);
    child.once('exit', (code) => done(code ?? 0));
  }),
};

/**
 * Arguments of `podman run` or `docker run` for the browser server. The container sees no file of the project except
 * the Playwright package, and its port is only open on this computer.
 * @param root project directory
 * @param version exact version of Playwright; each version needs its own browser, so it also selects the image
 * @param path secret path of the browser's address; the server refuses every other path
 */
export function browserArgs(root: string, version: string, path: string): string[] {
  return [
    'run', '--rm', '--init', '--ipc=host', '--name', CONTAINER_NAME, '--publish', `127.0.0.1:${BROWSER_PORT}:${BROWSER_PORT}`,
    '--volume', `${join(root, 'node_modules/playwright-core')}:/playwright-core:ro`,
    `mcr.microsoft.com/playwright:v${version}-noble`, 'node', '/playwright-core/cli.js', 'run-server', '--host', '0.0.0.0', '--port', String(BROWSER_PORT), '--path', path,
  ];
}

/**
 * Starts the browser server with the first container program that works, and waits until it ends.
 * @param root project directory
 * @param path secret path of the browser's address
 * @param runner starts the programs
 * @returns exit code of the container
 * @throws Error if the path is missing, or neither Podman nor Docker is running
 */
export async function runBrowser(root: string, path: string | undefined, runner: Runner = processRunner): Promise<number> {
  if (!path || path === '/') throw new Error('The browser needs a secret path. Start it through the visual tests.');
  // `info` also fails if the program is installed but its virtual machine is stopped.
  const engine: Engine | undefined = ENGINES.find((name) => runner.succeeds(name, ['info']));
  if (!engine) throw new Error('The visual tests need Podman or Docker. Start one of them, for example with "podman machine start".');
  const { version } = JSON.parse(await readFile(join(root, 'node_modules/playwright-core/package.json'), 'utf8')) as { version: string };
  runner.succeeds(engine, ['rm', '--force', CONTAINER_NAME]); // left over from a killed run, or kept by VS Code after a run
  return runner.foreground(engine, browserArgs(root, version, path));
}

/** Time of the newest change of a file, or of the files in a folder; 0 if it does not exist. */
async function changedAt(path: string): Promise<number> {
  const info = await stat(path).catch(() => undefined);
  if (!info) return 0;
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(0, ...await Promise.all((await readdir(path)).map((name) => changedAt(join(path, name)))));
}

/**
 * Whether the app has to be built before the visual tests: there is no build, or the source is newer.
 * @param root project directory
 */
export async function buildIsOutdated(root: string): Promise<boolean> {
  const built = await changedAt(join(root, 'dist/index.html'));
  return Math.max(...await Promise.all(SOURCES.map((path) => changedAt(join(root, path))))) > built;
}
