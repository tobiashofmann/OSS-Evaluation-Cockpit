// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import { scorecard } from '../providers/osv';
import type { RepoProvider } from '../providers/types';
import type { Ctx } from './util';
import { opt, ruleFetch } from './util';

async function fetchScore(ctx: Ctx): Promise<unknown | null> {
  const host = (await ctx.provider.getProject()).host;
  try {
    return (await scorecard(host, ctx.repo.owner, ctx.repo.repo, ruleFetch(ctx)))?.score ?? null;
  } catch (e) {
    if (e instanceof HttpError) throw new NotDeterminableError(`Scorecard: ${e.message}`);
    throw e;
  }
}

/** rule30: the OpenSSF Scorecard score reaches `minScore`; with no result `onNoScore` decides. */
export const rule30: Rule<RepoProvider> = {
  id: 'rule30',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    if (opt<string>(config, 'onNoScore', 'skip') !== 'skip') return true;
    return (await fetchScore(ctx)) !== null;
  },
  async run(ctx, config) {
    const score = await fetchScore(ctx);
    if (score === null) return false;
    if (typeof score !== 'number' || score < 0 || score > 10) throw new NotDeterminableError('Scorecard "score" is not a number between 0 and 10');
    return score >= opt(config, 'minScore', 5);
  },
};
