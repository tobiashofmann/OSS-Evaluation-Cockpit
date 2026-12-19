// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { execFile, spawn } from 'node:child_process';
import { userInfo } from 'node:os';

/** Names of the token environment variables the tool understands. */
export type TokenName = 'token' | 'gitlab_token';

/** Keychain service name per token (visible in the Keychain Access app). */
export const KEYCHAIN_SERVICES: Record<TokenName, string> = {
  token: 'oss-evaluation-cockpit-github',
  gitlab_token: 'oss-evaluation-cockpit-gitlab',
};

/** `security` exit code for "item could not be found". */
const NOT_FOUND = 44;

/** Result of one `security` call. */
export interface RunResult {
  code: number;
  stdout: string;
}

/**
 * Runs `/usr/bin/security`. With `inherit` the child uses the terminal directly, so macOS can prompt for a secret
 * that never passes through this process or the command line.
 */
export type Run = (args: string[], options?: { inherit?: boolean }) => Promise<RunResult>;

/** Default runner using the system `security` tool (no shell involved). */
export const securityRun: Run = (args, options) =>
  new Promise((resolve) => {
    if (options?.inherit) {
      const child = spawn('/usr/bin/security', args, { stdio: 'inherit' });
      child.on('error', () => resolve({ code: 1, stdout: '' }));
      child.on('close', (code) => resolve({ code: code ?? 1, stdout: '' }));
      return;
    }
    execFile('/usr/bin/security', args, { encoding: 'utf8' }, (error, stdout) => {
      const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
      resolve({ code, stdout });
    });
  });

/** Options shared by the helpers; all injectable for tests. */
export interface KeychainOptions {
  run?: Run;
  /** Defaults to `process.platform`. Only `darwin` has a Keychain. */
  platform?: string;
  /** Keychain account, defaults to the current user name. */
  account?: string;
}

const account = (o: KeychainOptions): string => o.account ?? userInfo().username;
const isMac = (o: KeychainOptions): boolean => (o.platform ?? process.platform) === 'darwin';

/**
 * Reads a token from the macOS Keychain. The first read may show a macOS permission dialog.
 * @param name token variable name
 * @param options injectable runner and platform
 * @returns the token, or `undefined` if there is no Keychain (not macOS) or no stored item
 * @throws Error if the Keychain refused access (denied, locked)
 */
export async function readKeychainToken(name: TokenName, options: KeychainOptions = {}): Promise<string | undefined> {
  if (!isMac(options)) return undefined;
  const res = await (options.run ?? securityRun)(['find-generic-password', '-a', account(options), '-s', KEYCHAIN_SERVICES[name], '-w']);
  if (res.code === NOT_FOUND) return undefined;
  if (res.code !== 0) {
    throw new Error(`Could not read ${name} from the macOS Keychain (security exit code ${res.code}). Access denied or Keychain locked? Unlock it or run "npm run token -- set".`);
  }
  return res.stdout.trim() || undefined;
}

/**
 * Stores (or updates) a token in the macOS Keychain. `-w` is passed without a value, so `security` asks for the secret
 * on the terminal: it never appears in the process list or in the shell history.
 * @returns `true` on success
 */
export async function storeKeychainToken(name: TokenName, options: KeychainOptions = {}): Promise<boolean> {
  if (!isMac(options)) throw new Error('The Keychain is only available on macOS. Use the environment variable or a .env file.');
  const res = await (options.run ?? securityRun)(
    ['add-generic-password', '-a', account(options), '-s', KEYCHAIN_SERVICES[name], '-U', '-w'],
    { inherit: true },
  );
  return res.code === 0;
}

/**
 * Removes a token from the macOS Keychain.
 * @returns `true` if an item was deleted, `false` if there was none
 */
export async function deleteKeychainToken(name: TokenName, options: KeychainOptions = {}): Promise<boolean> {
  if (!isMac(options)) return false;
  const res = await (options.run ?? securityRun)(['delete-generic-password', '-a', account(options), '-s', KEYCHAIN_SERVICES[name]]);
  return res.code === 0;
}

/**
 * Tells which tokens exist in the Keychain without reading the secret (no permission dialog).
 */
export async function keychainStatus(options: KeychainOptions = {}): Promise<Record<TokenName, boolean>> {
  const out: Record<TokenName, boolean> = { token: false, gitlab_token: false };
  if (!isMac(options)) return out;
  for (const name of Object.keys(out) as TokenName[]) {
    // Without -w or -g the call only checks that the item exists.
    const res = await (options.run ?? securityRun)(['find-generic-password', '-a', account(options), '-s', KEYCHAIN_SERVICES[name]]);
    out[name] = res.code === 0;
  }
  return out;
}

/**
 * Builds the environment for a run: variables that are already set win (CI, explicit override); missing ones are
 * read from the Keychain. Only the requested names are read, to avoid permission dialogs for unused platforms.
 * @param env base environment, usually `process.env`
 * @param names tokens that are needed
 * @param log receives one line per token naming the source, never the value
 * @param options injectable runner and platform
 */
export async function withKeychainTokens(
  env: Record<string, string | undefined>,
  names: readonly TokenName[],
  log: (message: string) => void = () => undefined,
  options: KeychainOptions = {},
): Promise<Record<string, string | undefined>> {
  const result = { ...env };
  for (const name of names) {
    if (env[name]) {
      log(`${name}: from environment`);
      continue;
    }
    const value = await readKeychainToken(name, options);
    if (value) {
      result[name] = value;
      log(`${name}: from macOS Keychain`);
    }
  }
  return result;
}
