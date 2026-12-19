// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule, RuleOutcome } from '../core/types';
import type { RepoProvider } from '../providers/types';

/** Longest text read as a license. The field comes from other people's repositories and ends up in the results. */
const MAX_LICENSE_LENGTH = 200;

/**
 * Reads the license a project states in the `package.json` in its root folder.
 * @param provider repository access
 * @returns the text of the field `license`, or `undefined` without a (readable) file or field, or if the text is too long
 */
async function packageJsonLicense(provider: RepoProvider): Promise<string | undefined> {
  const text = await provider.getFileText('package.json');
  if (text === null) return undefined;
  try {
    const license = (JSON.parse(text) as { license?: unknown } | null)?.license;
    if (typeof license !== 'string' || license.length > MAX_LICENSE_LENGTH) return undefined;
    return license.trim() || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Tells whether the allow list covers a license from a `package.json`. Of a choice such as `(MIT OR GPL-3.0)` one
 * allowed license is enough; any other combination is not resolved and counts as not allowed.
 * @param stated SPDX id or expression
 * @param allowed SPDX ids
 */
function isAllowed(stated: string, allowed: readonly string[]): boolean {
  const flat = stated.startsWith('(') && stated.endsWith(')') ? stated.slice(1, -1) : stated;
  const words = flat.trim().toLowerCase().split(/\s+/);
  // Only `A` or `A OR B OR …`: every second word is OR. Nested parentheses, AND and WITH are never resolved.
  if (/[()]/.test(flat) || words.length % 2 === 0 || words.some((word, i) => (i % 2 === 1) !== (word === 'or'))) return false;
  return words.some((word) => allowed.some((a) => a.toLowerCase() === word));
}

/**
 * rule5: the license is on the allow list (GitHub: exact SPDX id, GitLab: case-insensitive key). If the platform does
 * not recognize a license, the field `license` of the `package.json` decides. A failure names the license found.
 */
export const rule5: Rule<RepoProvider> = {
  id: 'rule5',
  platforms: ['github', 'gitlab'],
  async run(ctx, config): Promise<boolean | RuleOutcome> {
    if (!Array.isArray(config.config.licenses) || config.config.licenses.length === 0) throw new NotDeterminableError('Config "licenses" must be a non-empty list');
    const allowed = config.config.licenses.map(String);
    const recognized = (await ctx.provider.getProject()).license;
    let license = recognized;
    // GitLab reports a license file it does not recognize as `other`; GitHub's NOASSERTION is already left out.
    if (!recognized || recognized.toLowerCase() === 'other') {
      license = await packageJsonLicense(ctx.provider);
      if (!license) return { result: false, reason: { text: 'License not recognized, and none stated in package.json', key: 'licenseUnknown' } };
      if (isAllowed(license, allowed)) return true;
    } else if (ctx.repo.platform === 'gitlab' ? allowed.some((l) => l.toLowerCase() === recognized.toLowerCase()) : allowed.includes(recognized)) {
      return true;
    }
    return { result: false, reason: { text: `License not allowed: ${license}`, key: 'licenseNotAllowed', params: { license: license! } } };
  },
};
