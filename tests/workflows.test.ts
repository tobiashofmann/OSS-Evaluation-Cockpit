// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Job {
  needs?: string | string[];
  permissions?: Record<string, string>;
  uses?: string;
  if?: string;
  environment?: string | { name: string };
  with?: Record<string, string>;
  outputs?: Record<string, string>;
  steps?: { id?: string; uses?: string; run?: string; if?: string; 'continue-on-error'?: boolean; with?: Record<string, unknown> }[];
}
interface Workflow {
  on: Record<string, { branches?: string[]; 'branches-ignore'?: string[]; paths?: string[]; inputs?: Record<string, unknown>; outputs?: Record<string, { value: string }> } | null>;
  jobs: Record<string, Job>;
}
const load = (name: string): Workflow => parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8')) as Workflow;

describe('deployment gate', () => {
  const ci = load('ci');
  const deploy = load('deploy');
  const checks = ci.jobs.verify!.steps!;

  it('runs the checks before the deployment, without a condition that skips them', () => {
    expect(deploy.jobs.verify!.uses).toBe('./.github/workflows/ci.yml');
    expect(deploy.jobs.build!.needs).toBe('verify');
    expect(deploy.jobs.deploy!.needs).toBe('build');
    // Only main publishes; without a status function the condition still requires successful checks.
    expect(deploy.jobs.build!.if).toBe("github.ref == 'refs/heads/main'");
    expect(Object.keys(deploy.jobs).sort()).toEqual(['build', 'deploy', 'verify']);
  });

  it('lets lint, tests and build fail the checks', () => {
    for (const command of ['npm run lint', 'npm run test:coverage', 'npm run build', 'npm run test:visual', 'npm run docs:build']) {
      const step = checks.find((s) => s.run === command);
      expect(step, command).toBeDefined();
      expect([step!.if, step!['continue-on-error']], command).toEqual([undefined, undefined]);
    }
  });

  it('builds exactly the commit that was checked', () => {
    expect(ci.on.workflow_call?.outputs?.sha?.value).toBe('${{ jobs.verify.outputs.sha }}');
    expect(ci.jobs.verify!.outputs?.sha).toBe('${{ steps.commit.outputs.sha }}');
    expect(checks.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.ref).toBe('${{ inputs.ref }}');
    expect(deploy.jobs.verify!.with?.ref).toBe('${{ github.ref }}');
    expect(deploy.jobs.build!.steps!.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.ref).toBe('${{ needs.verify.outputs.sha }}');
  });

  it('publishes the assembled website with app, documentation and reports (ADR-018)', () => {
    const steps = deploy.jobs.build!.steps!;
    const at = (command: string): number => steps.findIndex((s) => s.run === command);
    const history = steps.findIndex((s) => s.run?.includes('allure-history.jsonl'));
    expect(history).toBeGreaterThan(-1);
    expect(at('npm run reports')).toBeGreaterThan(history);
    for (const part of ['npm run build', 'npm run docs:build', 'npm run reports']) {
      expect(at(part), part).toBeGreaterThan(-1);
      expect(at('npm run site:assemble'), part).toBeGreaterThan(at(part));
    }
    expect(steps.find((s) => s.uses?.startsWith('actions/upload-pages-artifact'))?.with?.path).toBe('_site');
  });

  it('collects the unit tests and the visual tests before it builds the Allure report', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    const steps = scripts.reports!.split(' && ');
    for (const [name, config] of [['reports:tests', 'vitest.reports.config.ts'], ['reports:visual', 'visual.reports.config.ts']] as const) {
      expect(scripts[name]).toContain(config);
      expect(readFileSync(config, 'utf8')).toContain("resultsDir: 'reports/allure-results'");
      expect(steps.indexOf(`npm run ${name}`), name).toBeGreaterThan(-1);
      expect(steps.indexOf('npm run reports:allure'), name).toBeGreaterThan(steps.indexOf(`npm run ${name}`));
    }
  });

  it('gives only the job without npm code the right to publish (ADR-017)', () => {
    expect((deploy as Workflow & { permissions: unknown }).permissions).toEqual({ contents: 'read' });
    expect(deploy.jobs.build!.permissions).toEqual({ contents: 'read', pages: 'read' });
    expect(deploy.jobs.deploy!.permissions).toEqual({ pages: 'write', 'id-token': 'write' });
    expect(deploy.jobs.deploy!.steps!.map((s) => s.uses?.split('@')[0])).toEqual(['actions/deploy-pages']);
  });

  it('is also used when the evaluation publishes new results', () => {
    expect(load('evaluate').jobs.deploy!.uses).toBe('./.github/workflows/deploy.yml');
  });
});

describe('workflow triggers', () => {
  const ci = load('ci');
  const deploy = load('deploy');

  it('publishes every push to main, without a path filter', () => {
    expect(deploy.on.push).toEqual({ branches: ['main'] });
  });

  it('checks a push to main only once: CI ignores that branch', () => {
    expect(ci.on.push).toEqual({ 'branches-ignore': ['main'] });
  });

  it('runs a pull request only for forks, so a branch of this repository is not checked twice', () => {
    expect(ci.on).toHaveProperty('pull_request');
    expect(ci.jobs.verify!.if).toBe("github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name != github.repository");
  });

  it('does not let any other workflow than the deployment publish', () => {
    for (const name of ['ci', 'evaluate']) {
      const steps = Object.values(load(name).jobs).flatMap((job) => job.steps ?? []);
      expect(steps.some((s) => s.uses?.startsWith('actions/deploy-pages')), name).toBe(false);
    }
  });
});

describe('result commit of the evaluation', () => {
  const steps = load('evaluate').jobs.commit!.steps!;

  it('rebases onto the current branch before it pushes, with the history at hand', () => {
    const script = steps.find((s) => s.run?.includes('git push'))!.run!;
    expect(script.indexOf('git pull --rebase origin "$GITHUB_REF_NAME"')).toBeGreaterThan(script.indexOf('git commit'));
    expect(script.indexOf('git push')).toBeGreaterThan(script.indexOf('git pull --rebase'));
    expect(steps.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.['fetch-depth']).toBe(0);
  });
});

describe('write access of the evaluation (ADR-017)', () => {
  const { jobs } = load('evaluate');

  it('runs the npm code with a token that can only read, and keeps no token in the checkout', () => {
    expect(jobs.evaluate!.permissions).toEqual({ contents: 'read' });
    expect(jobs.evaluate!.steps!.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.['persist-credentials']).toBe(false);
    expect(jobs.evaluate!.steps!.some((s) => s.run?.includes('git push'))).toBe(false);
  });

  it('lets only the commit job write, and that job runs no npm code', () => {
    const writers = Object.entries(jobs).filter(([, job]) => job.permissions?.contents === 'write').map(([name]) => name);
    expect(writers).toEqual(['commit']);
    expect(jobs.commit!.needs).toBe('evaluate');
    const steps = jobs.commit!.steps!;
    expect(steps.some((s) => /\b(npm|npx|node)\b/.test(s.run ?? '') || s.uses?.startsWith('actions/setup-node'))).toBe(false);
  });

  it('hands over only the data folder and commits only result files', () => {
    const upload = jobs.evaluate!.steps!.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    const download = jobs.commit!.steps!.find((s) => s.uses?.startsWith('actions/download-artifact'));
    expect(upload?.with).toMatchObject({ name: 'data', path: 'data/' });
    expect(download?.with).toMatchObject({ name: 'data', path: 'data' });
    const steps = jobs.commit!.steps!;
    const check = steps.findIndex((s) => s.run?.includes("-name '*.json' -o -name '*.md'"));
    expect(check).toBeGreaterThan(steps.indexOf(download!));
    expect(steps.findIndex((s) => s.run?.includes('git commit'))).toBeGreaterThan(check);
  });

  it('gives the deploy key only to the checkout of the commit job', () => {
    const key = '${{ secrets.EVAL_DEPLOY_KEY }}';
    expect(jobs.commit!.steps!.find((s) => s.uses?.startsWith('actions/checkout'))?.with?.['ssh-key']).toBe(key);
    expect(jobs.commit!.environment).toBe('evaluation-commit');
    expect(JSON.stringify(jobs).split(key)).toHaveLength(2);
    expect(JSON.stringify(jobs.evaluate)).not.toContain('EVAL_DEPLOY_KEY');
  });

  it('publishes after the result commit, but not twice if the push with the deploy key already does', () => {
    expect(jobs.deploy!.needs).toBe('commit');
    expect(jobs.commit!.outputs?.deploy_key).toBe('${{ steps.key.outputs.present }}');
    expect(jobs.deploy!.if).toBe("needs.commit.outputs.deploy_key != 'true'");
  });
});

describe('external actions (ADR-017)', () => {
  it('are pinned to a commit', () => {
    const uses = ['ci', 'deploy', 'evaluate'].flatMap((name) => Object.values(load(name).jobs)).flatMap((job) => (job.steps ?? []).flatMap((s) => s.uses ?? []));
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/@[0-9a-f]{40}$/);
  });
});
