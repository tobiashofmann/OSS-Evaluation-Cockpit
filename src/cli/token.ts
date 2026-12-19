// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { isEntryPoint } from './entry';
import { deleteKeychainToken, keychainStatus, storeKeychainToken } from './keychain';
import type { KeychainOptions, TokenName } from './keychain';

const PLATFORMS: Record<string, TokenName> = { github: 'token', gitlab: 'gitlab_token' };
const USAGE = 'Usage: npm run token -- <set|delete> <github|gitlab>   |   npm run token -- status';

/**
 * Handles `npm run token -- ...`: store, remove and list tokens in the macOS Keychain. Never prints a token.
 * @param argv arguments after the script name
 * @param out output sink
 * @param options injectable runner and platform
 * @returns process exit code
 */
export async function runTokenCommand(argv: string[], out: (line: string) => void, options: KeychainOptions = {}): Promise<number> {
  const [command, platform] = argv;
  if (command === 'status') {
    const status = await keychainStatus(options);
    out(`GitHub token (token):        ${status.token ? 'stored in Keychain' : 'not stored'}`);
    out(`GitLab token (gitlab_token): ${status.gitlab_token ? 'stored in Keychain' : 'not stored'}`);
    return 0;
  }
  const name = platform ? PLATFORMS[platform] : undefined;
  if ((command !== 'set' && command !== 'delete') || !name) {
    out(USAGE);
    return 2;
  }
  try {
    if (command === 'set') {
      out(`Paste the ${platform} token at the prompt (input is hidden, it is not stored in a file).`);
      const ok = await storeKeychainToken(name, options);
      out(ok ? `Stored the ${platform} token in the macOS Keychain.` : 'Nothing was stored (cancelled or failed).');
      return ok ? 0 : 1;
    }
    const deleted = await deleteKeychainToken(name, options);
    out(deleted ? `Removed the ${platform} token from the macOS Keychain.` : `No ${platform} token in the Keychain.`);
    return 0;
  } catch (e) {
    out(e instanceof Error ? e.message : String(e));
    return 1;
  }
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await runTokenCommand(process.argv.slice(2), (l) => console.log(l));
}
