// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main as evaluate } from '../src/cli/main';
import { main as serve } from '../src/server/main';

const config = await readFile('config/config.json', 'utf8');

/** A project folder without repositories, so nothing needs a token or the network. */
async function folder(configText: string = config) {
  const dir = await mkdtemp(join(tmpdir(), 'cockpit-main-'));
  await writeFile(join(dir, 'config.json'), configText);
  await writeFile(join(dir, 'repos.json'), JSON.stringify({ repos: [] }));
  return { dir, args: ['--config', join(dir, 'config.json'), '--repos', join(dir, 'repos.json')] };
}

let logged: string[];
let errors: unknown[];
let written: string[];

beforeEach(() => {
  logged = [];
  errors = [];
  written = [];
  vi.spyOn(console, 'log').mockImplementation((m: string) => void logged.push(m));
  vi.spyOn(console, 'error').mockImplementation((m: unknown) => void errors.push(m));
});
afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

describe('command line entry', () => {
  it('prints wrong arguments as a message without a stack trace and fails', async () => {
    await evaluate(['--parallel', '0']);
    expect(errors).toEqual([expect.stringMatching(/^Usage: evaluate .*--parallel needs a number/s)]);
    expect(process.exitCode).toBe(1);
  });

  it('prints the problems of an invalid configuration and fails', async () => {
    const s = await folder('{"rules": 1}');
    await evaluate([...s.args, '--out', join(s.dir, 'data'), '--quiet']);
    expect(errors).toEqual([expect.stringContaining('config')]);
    expect(typeof errors[0]).toBe('string');
    expect(process.exitCode).toBe(1);
  });

  it('prints a damaged result file as a message and fails', async () => {
    const s = await folder();
    await writeFile(join(s.dir, 'repos.json'), JSON.stringify({ repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a' }] }));
    await mkdir(join(s.dir, 'data/projects/github.com__o__a'), { recursive: true });
    await writeFile(join(s.dir, 'data/projects/github.com__o__a/index.json'), '{broken');
    vi.stubEnv('token', 'x');
    await evaluate([...s.args, '--out', join(s.dir, 'data'), '--quiet']);
    vi.unstubAllEnvs();
    expect(errors).toEqual([expect.stringContaining('Damaged result file')]);
    expect(process.exitCode).toBe(1);
  });

  it('fails if no project could be read', async () => {
    const s = await folder();
    await writeFile(join(s.dir, 'repos.json'), JSON.stringify({ repos: [{ name: 'A', type: 'component', owner: 'o', repo: 'a' }] }));
    vi.stubEnv('token', 'x');
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }));
    await evaluate([...s.args, '--out', join(s.dir, 'data'), '--quiet']);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect(errors).toEqual([expect.stringContaining('No project could be read')]);
    expect(process.exitCode).toBe(1);
  });

  it('passes unexpected errors on as they are', async () => {
    const s = await folder();
    // The empty repos.json keeps the test away from tokens and the Keychain.
    await evaluate(['--config', join(s.dir, 'missing.json'), '--repos', join(s.dir, 'repos.json'), '--out', join(s.dir, 'data'), '--quiet']);
    expect(errors[0]).toBeInstanceOf(Error);
    expect(process.exitCode).toBe(1);
  });

  it('writes the result files and the short summary with --quiet', async () => {
    const s = await folder();
    await evaluate([...s.args, '--out', join(s.dir, 'data'), '--quiet', '--only', ' ', '--variant', 'default', '--timeout', '5']);
    expect(logged).toEqual(['Evaluated 0 project(s).']);
    expect(errors).toEqual([]);
    expect(process.exitCode).toBeUndefined();
    expect(JSON.parse(await readFile(join(s.dir, 'data/index.json'), 'utf8'))).toMatchObject({ projects: [] });
  });

  it('shows the progress view by default and restores console.warn afterwards', async () => {
    const s = await folder();
    vi.spyOn(process.stdout, 'write').mockImplementation((text) => written.push(String(text)) > 0);
    const warn = console.warn;
    await evaluate([...s.args, '--out', join(s.dir, 'data')]);
    expect(written.join('')).toContain('Done: 0 project run(s)');
    expect(console.warn).toBe(warn);
  });
});

describe('server entry', () => {
  const servers: Server[] = [];
  afterEach(async () => {
    await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
  });

  it('listens on the loopback address, serves the API and names the address', async () => {
    const s = await folder();
    const server = await serve(['--port', '0', ...s.args, '--data', join(s.dir, 'data'), '--dist', join(s.dir, 'dist')]);
    servers.push(server);
    const { address, port } = server.address() as AddressInfo;
    expect(address).toBe('127.0.0.1');
    expect(await (await fetch(`http://127.0.0.1:${port}/api/capabilities`)).json()).toEqual({ write: true, flavor: 'server' });
    expect(logged).toContain(`OSS Evaluation Cockpit (local server, write access): http://127.0.0.1:${port}`);
  });

  it('fails if the port is taken', async () => {
    const s = await folder();
    const args = [...s.args, '--data', join(s.dir, 'data'), '--dist', join(s.dir, 'dist')];
    const first = await serve(['--port', '0', ...args]);
    servers.push(first);
    await expect(serve(['--port', String((first.address() as AddressInfo).port), ...args])).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});
