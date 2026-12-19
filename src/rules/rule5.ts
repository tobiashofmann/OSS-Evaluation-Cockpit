// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule, RuleOutcome } from '../core/types';
import type { RepoProvider } from '../providers/types';

/**
 * Reads the license a project states in the `package.json` in its root folder.
 * @param provider repository access
 * @returns the text of the field `license`, or `undefined` without a (readable) file or field
 */
async function packageJsonLicense(provider: RepoProvider): Promise<string | undefined> {
  const text = await provider.getFileText('package.json');
  if (text === null) return undefined;
  try {
    const license = (JSON.parse(text) as { license?: unknown } | null)?.license;
    return typeof license === 'string' && license.trim() !== '' ? license.trim() : undefined;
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
  const ids = stated.replace(/^\((.*)\)$/, '$1').split(/\s+OR\s+/i);
  return ids.some((id) => allowed.some((a) => a.toLowerCase() === id.toLowerCase()));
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
