// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { neededTokens } from '../src/cli/main';
import {
  KEYCHAIN_SERVICES, deleteKeychainToken, keychainStatus, readKeychainToken, securityRun, storeKeychainToken, withKeychainTokens,
} from '../src/cli/keychain';
import type { Run } from '../src/cli/keychain';
import { runTokenCommand } from '../src/cli/token';
import { ConfigError, requireTokens } from '../src/core/validate';

const mac = { platform: 'darwin', account: 'tester' };
/** Fake `security`: records calls and answers from a store of service -> secret. */
function fakeSecurity(store: Record<string, string>, calls: { args: string[]; inherit?: boolean }[] = []): Run {
  return async (args, options) => {
    calls.push({ args, inherit: options?.inherit });
    const service = args[args.indexOf('-s') + 1]!;
    const has = service in store;
    switch (args[0]) {
      case 'find-generic-password':
        if (!has) return { code: 44, stdout: '' };
        return { code: 0, stdout: args.includes('-w') ? `${store[service]}\n` : 'keychain: ...attributes only' };
      case 'add-generic-password':
        store[service] = 'typed-at-prompt';
        return { code: 0, stdout: '' };
      case 'delete-generic-password':
        if (!has) return { code: 44, stdout: '' };
        delete store[service];
        return { code: 0, stdout: '' };
      default:
        return { code: 1, stdout: '' };
    }
  };
}

describe('readKeychainToken', () => {
  it('reads the secret with the service and account of the tool', async () => {
    const calls: { args: string[] }[] = [];
    const run = fakeSecurity({ [KEYCHAIN_SERVICES.token]: 'ghp_secret' }, calls);
    expect(await readKeychainToken('token', { ...mac, run })).toBe('ghp_secret');
    expect(calls[0]!.args).toEqual(['find-generic-password', '-a', 'tester', '-s', 'oss-evaluation-cockpit-github', '-w']);
  });
  it('returns undefined when the item does not exist or on other platforms', async () => {
    expect(await readKeychainToken('gitlab_token', { ...mac, run: fakeSecurity({}) })).toBeUndefined();
    let called = false;
    const run: Run = async () => ((called = true), { code: 0, stdout: 'x' });
    expect(await readKeychainToken('token', { platform: 'linux', run })).toBeUndefined();
    expect(called).toBe(false);
  });
  it('throws a helpful error when access is denied, and ignores an empty secret', async () => {
    await expect(readKeychainToken('token', { ...mac, run: async () => ({ code: 51, stdout: '' }) })).rejects.toThrow(/exit code 51.*denied or Keychain locked/i);
    expect(await readKeychainToken('token', { ...mac, run: async () => ({ code: 0, stdout: '\n' }) })).toBeUndefined();
  });
});

describe('store, delete and status', () => {
  it('stores through the interactive prompt: the secret is never an argument', async () => {
    const calls: { args: string[]; inherit?: boolean }[] = [];
    const store: Record<string, string> = {};
    expect(await storeKeychainToken('token', { ...mac, run: fakeSecurity(store, calls) })).toBe(true);
    expect(calls[0]).toEqual({ args: ['add-generic-password', '-a', 'tester', '-s', 'oss-evaluation-cockpit-github', '-U', '-w'], inherit: true });
    expect(calls[0]!.args[calls[0]!.args.length - 1]).toBe('-w'); // -w has no value
    expect(await storeKeychainToken('token', { ...mac, run: async () => ({ code: 1, stdout: '' }) })).toBe(false);
    await expect(storeKeychainToken('token', { platform: 'win32' })).rejects.toThrow(/only available on macOS/);
  });
  it('deletes and reports the presence of tokens without reading secrets', async () => {
    const calls: { args: string[] }[] = [];
    const store = { [KEYCHAIN_SERVICES.token]: 'a' };
    const run = fakeSecurity(store, calls);
    expect(await keychainStatus({ ...mac, run })).toEqual({ token: true, gitlab_token: false });
    expect(calls.every((c) => !c.args.includes('-w') && !c.args.includes('-g'))).toBe(true);
    expect(await deleteKeychainToken('token', { ...mac, run })).toBe(true);
    expect(await deleteKeychainToken('token', { ...mac, run })).toBe(false);
    expect(await deleteKeychainToken('token', { platform: 'linux', run })).toBe(false);
    expect(await keychainStatus({ platform: 'linux', run })).toEqual({ token: false, gitlab_token: false });
  });
});

describe('withKeychainTokens', () => {
  it('prefers the environment, reads only missing tokens and never logs the value', async () => {
    const calls: { args: string[] }[] = [];
    const run = fakeSecurity({ [KEYCHAIN_SERVICES.token]: 'ghp_from_keychain', [KEYCHAIN_SERVICES.gitlab_token]: 'glpat_x' }, calls);
    const logs: string[] = [];
    const env = await withKeychainTokens({ token: 'from_env' }, ['token', 'gitlab_token'], (m) => logs.push(m), { ...mac, run });
    expect(env.token).toBe('from_env');
    expect(env.gitlab_token).toBe('glpat_x');
    expect(calls).toHaveLength(1); // the Keychain was not asked for `token`
    expect(logs).toEqual(['token: from environment', 'gitlab_token: from macOS Keychain']);
    expect(logs.join(' ')).not.toMatch(/glpat_x|from_env/);
  });
  it('leaves tokens unset when nothing is stored', async () => {
    const env = await withKeychainTokens({}, ['token'], undefined, { ...mac, run: fakeSecurity({}) });
    expect(env.token).toBeUndefined();
  });
});

describe('runTokenCommand', () => {
  const run = (argv: string[], store: Record<string, string> = {}) => {
    const lines: string[] = [];
    return runTokenCommand(argv, (l) => lines.push(l), { ...mac, run: fakeSecurity(store) }).then((code) => ({ code, text: lines.join('\n') }));
  };
  it('sets, deletes and shows status without printing a token', async () => {
    const store: Record<string, string> = {};
    expect(await run(['set', 'github'], store)).toMatchObject({ code: 0, text: expect.stringContaining('Stored the github token') });
    const status = await run(['status'], store);
    expect(status.text).toContain('stored in Keychain');
    expect(status.text).not.toContain('typed-at-prompt');
    expect((await run(['delete', 'github'], store)).text).toContain('Removed the github token');
    expect((await run(['delete', 'github'], store)).text).toContain('No github token');
  });
  it('rejects bad usage and reports errors', async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(['set', 'bitbucket'])).code).toBe(2);
    expect((await runTokenCommand(['set', 'github'], () => undefined, { platform: 'linux' }))).toBe(1);
    const failed = await runTokenCommand(['set', 'gitlab'], () => undefined, { ...mac, run: async () => ({ code: 1, stdout: '' }) });
    expect(failed).toBe(1);
  });
});

describe('neededTokens and missing token message', () => {
  it('derives the needed tokens from repos.json', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cockpit-kc-'));
    const write = async (name: string, content: string) => (await writeFile(join(dir, name), content), join(dir, name));
    expect(await neededTokens(await write('a.json', '{"repos":[{"owner":"o","repo":"r"}]}'))).toEqual(['token']);
    expect(await neededTokens(await write('b.json', '{"repos":[{"platform":"gitlab"},{"platform":"github"}]}'))).toEqual(['token', 'gitlab_token']);
    expect(await neededTokens(await write('c.json', '{"repos":[{"platform":"gitlab"}]}'))).toEqual(['gitlab_token']);
    expect(await neededTokens(join(dir, 'missing.json'))).toEqual(['token', 'gitlab_token']);
  });
  it('mentions the Keychain in the error', () => {
    expect(() => requireTokens({ repos: [{ name: 'x', type: 'component', owner: 'o', repo: 'r' }] }, {})).toThrow(/npm run token -- set github/);
    expect(() => requireTokens({ repos: [{ name: 'x', type: 'component', owner: 'o', repo: 'r' }] }, {})).toThrow(ConfigError);
  });
});

describe('securityRun (read-only smoke test of the real tool)', () => {
  it.runIf(process.platform === 'darwin')('reports "not found" (44) for an unknown item without prompting', async () => {
    const res = await securityRun(['find-generic-password', '-a', 'nobody', '-s', 'oss-evaluation-cockpit-test-does-not-exist']);
    expect(res.code).toBe(44);
  });
});
