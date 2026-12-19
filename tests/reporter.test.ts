// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { EvaluationEvent } from '../src/cli/evaluate';
import { ProgressReporter, processTerminal, renderProject, ruleCounter } from '../src/cli/reporter';
import type { ProjectView, RuleRow, Terminal } from '../src/cli/reporter';
import type { RuleState } from '../src/core/engine';

const ESC = '\u001b';

/** A terminal that records what is written. */
function fakeTerminal(interactive: boolean, size = { columns: 100, rows: 40 }, color = false) {
  const writes: string[] = [];
  const terminal: Terminal = { write: (t) => writes.push(t), interactive, color, size: () => size };
  return { terminal, writes, text: () => writes.join('') };
}

const start: EvaluationEvent = { type: 'project-start', index: 1, total: 2, project: 'o/a', variantName: 'All Checks (Defaults)' };
const rule = (id: string, state: RuleState, note?: string): EvaluationEvent => ({ type: 'rule', rule: { id, title: `Title ${id}`, state, ...(note ? { note } : {}) } });
const done = (extra: Partial<Extract<EvaluationEvent, { type: 'project-done' }>> = {}): EvaluationEvent => ({
  type: 'project-done', index: 1, total: 2, project: 'o/a', variantName: 'All Checks (Defaults)', status: 'red', counts: { passed: 1, failed: 2, errors: 1 }, ...extra,
});
/** A complete small run of one project: rule4 does not apply, rule5 fails its precondition. */
const events: EvaluationEvent[] = [
  start,
  rule('rule4', 'skipped', 'not for gitlab'),
  ...['rule1', 'rule2', 'rule3', 'rule5', 'rule6'].map((id) => rule(id, 'waiting')),
  rule('rule1', 'running'), rule('rule2', 'running'), rule('rule1', 'passed'),
  rule('rule3', 'running'), rule('rule2', 'failed'),
  rule('rule5', 'running'), rule('rule5', 'skipped', 'precondition not met'),
  rule('rule3', 'error', 'HTTP 403'),
];

const view = (rows: [string, RuleState][]): ProjectView => ({
  index: 3, total: 17, project: 'o/a', variantName: 'Strict', startedAt: 0,
  rules: new Map(rows.map(([id, state]) => [id, { id, title: `Title ${id}`, state, startedAt: state === 'waiting' ? undefined : 0 } satisfies RuleRow])),
});
const many = (state: RuleState, n: number, from = 0): [string, RuleState][] => Array.from({ length: n }, (_, i) => [`rule${from + i + 1}`, state]);

describe('rule counter', () => {
  it('counts completed, running and total; rules that never apply are left out', () => {
    const rules: RuleRow[] = [
      { id: 'a', title: '', state: 'passed', startedAt: 0 }, { id: 'b', title: '', state: 'running', startedAt: 0 },
      { id: 'c', title: '', state: 'waiting' }, { id: 'd', title: '', state: 'skipped' }, { id: 'e', title: '', state: 'skipped', startedAt: 0 },
    ];
    expect(ruleCounter(rules)).toEqual({ completed: 2, running: 1, total: 4 });
  });
});

describe('live project view', () => {
  it('shows counters and groups the rules by state', () => {
    const lines = renderProject(view([['rule1', 'passed'], ['rule2', 'running'], ['rule3', 'failed'], ['rule4', 'error'], ['rule5', 'waiting']]), 2, 3000, { columns: 100, rows: 40 }).map((l) => l.text);
    expect(lines[0]).toBe('[3/17] o/a (Strict)  3s');
    expect(lines[1]).toContain('rules 3/1/5');
    expect(lines.slice(2, -1)).toEqual([
      '  running        1  rule2  Title rule2 (3s)',
      '  passed         1  rule1',
      '  failed         1  rule3  Title rule3',
      '  failed to run  1  rule4  Title rule4',
      '  waiting        1  rule5',
    ]);
    expect(lines.at(-1)).toContain('projects 2/1/17');
  });

  it('lists many ids in wrapped lines within the width', () => {
    const lines = renderProject(view(many('waiting', 30)), 0, 0, { columns: 60, rows: 40 }).map((l) => l.text);
    const waiting = lines.slice(2, -1);
    expect(waiting.length).toBeGreaterThan(1);
    expect(waiting.every((l) => l.length <= 59)).toBe(true);
    expect(waiting.join(' ')).toContain('rule30');
  });

  it('shortens groups and cuts the rest to fit the height', () => {
    const rows = [...many('failed', 8), ...many('passed', 8, 8), ...many('waiting', 20, 16)];
    const medium = renderProject(view(rows), 0, 0, { columns: 60, rows: 16 }).map((l) => l.text);
    expect(medium.length).toBeLessThanOrEqual(15);
    expect(medium).toContain('  waiting       20');
    expect(medium.join('\n')).toContain('Title rule8');
    const tiny = renderProject(view([...many('running', 10), ...rows.map(([id, s]) => [`x${id}`, s] as [string, RuleState])]), 0, 0, { columns: 60, rows: 8 });
    expect(tiny.length).toBeLessThanOrEqual(7);
    expect(tiny.at(-2)?.text).toContain('more lines');
    expect(tiny.at(-1)?.text).toContain('projects');
  });
});

describe('progress reporter', () => {
  it('writes one line per finished rule and a summary without a terminal', () => {
    const t = fakeTerminal(false);
    let time = 0;
    const reporter = new ProgressReporter(t.terminal, () => time);
    for (const e of events) reporter.handle(e);
    time = 75_000;
    reporter.handle(done());
    reporter.finish();
    const out = t.text();
    expect(out).not.toContain(ESC);
    expect(out).toContain('[1/2] o/a\n');
    expect(out).toContain('rules 1/1/5  passed        rule1 Title rule1');
    expect(out).toContain('failed to run rule3 Title rule3: HTTP 403');
    expect(out).toContain('skipped       rule4 Title rule4: not for gitlab');
    expect(out).toContain('[1/2] o/a  red      1 passed,  1 failed,  1 failed to run,  2 skipped  (1m 15s)  projects 1/0/2');
    expect(out).toContain('Done: 1 project run(s) in 1m 15s: 1 red');
    expect(out).not.toContain('waiting');
  });

  it('redraws the running project in place and leaves only the summary', () => {
    const t = fakeTerminal(true);
    const reporter = new ProgressReporter(t.terminal, () => 0);
    for (const e of events) reporter.handle(e);
    expect(t.text()).toContain(`${ESC}[0J`);
    reporter.log('a warning');
    reporter.tick();
    t.writes.length = 0;
    reporter.handle(done({ variantName: 'Strict' }));
    expect(t.writes[0]).toMatch(new RegExp(`^${ESC}\\[\\d+A`));
    expect(t.writes.slice(1)).toEqual(['[1/2] o/a (Strict)  red      1 passed,  1 failed,  1 failed to run,  2 skipped  ( 0s)\n']);
    reporter.tick();
    expect(t.writes).toHaveLength(2);
  });

  it('cuts redrawn lines to the width and uses colors if allowed', () => {
    const t = fakeTerminal(true, { columns: 30, rows: 20 }, true);
    const reporter = new ProgressReporter(t.terminal, () => 0);
    reporter.handle(start);
    reporter.handle(rule('rule1', 'running'));
    expect(t.text()).toContain('…');
    expect(t.text()).toContain(`${ESC}[36m`);
  });

  it('reports a project that cannot be evaluated and removes control characters from messages', () => {
    const t = fakeTerminal(false);
    const reporter = new ProgressReporter(t.terminal, () => 0);
    reporter.handle(rule('rule1', 'running'));
    reporter.handle(start);
    reporter.handle(done({ status: 'none', counts: { passed: 0, failed: 0, errors: 0 }, error: `HTTP 404${ESC}[2J\nx` }));
    reporter.finish();
    expect(t.text()).toMatch(/none {4}not evaluated +\( 0s\) {2}projects 1\/0\/2 {2}HTTP 404 \[2J x/);
    expect(t.text()).not.toContain(ESC);
    expect(t.text()).toContain('1 not evaluated');
  });

  it('aligns names, status, counts and times of all summary lines', () => {
    const t = fakeTerminal(true);
    let time = 0;
    const reporter = new ProgressReporter(t.terminal, () => time);
    const projects = [{ project: 'o/a', variantName: 'All Checks (Defaults)' }, { project: 'organisation/long-name', variantName: 'All Checks (Defaults)' }, { project: 'o/b', variantName: 'Strict' }];
    reporter.handle({ type: 'run-start', projects });
    const results = [
      { status: 'red' as const, counts: { passed: 3, failed: 13, errors: 0 }, ms: 7000 },
      { status: 'yellow' as const, counts: { passed: 28, failed: 8, errors: 1 }, ms: 27000 },
      { status: 'none' as const, counts: { passed: 0, failed: 0, errors: 0 }, ms: 0, error: 'HTTP 404' },
    ];
    const lines = results.map(({ ms, ...result }, i) => {
      const meta = { index: i + 8, total: 17, ...projects[i]! };
      reporter.handle({ type: 'project-start', ...meta });
      time += ms;
      t.writes.length = 0;
      reporter.handle({ type: 'project-done', ...meta, ...result });
      return t.writes.at(-1)!;
    });
    expect(lines[0]!.startsWith('[ 8/17] o/a ')).toBe(true);
    // Status, and both ends of the time column; "(Strict)" is part of the name.
    for (const column of [/ (red|yellow|none) /, /\( ?\d+s\)/, /s\)/]) expect(new Set(lines.map((l) => l.search(column))).size).toBe(1);
    expect(lines[0]!.indexOf(' 3 passed')).toBe(lines[1]!.indexOf('28 passed'));
    expect(lines[0]!.indexOf('failed to run')).toBe(lines[1]!.indexOf('failed to run'));
  });

  it('finishes a run without projects', () => {
    const t = fakeTerminal(false);
    new ProgressReporter(t.terminal, () => 0).finish();
    expect(t.text()).toBe('Done: 0 project run(s) in 0s\n');
  });
});

describe('process terminal', () => {
  it('redraws only on a real terminal and respects NO_COLOR', () => {
    const written: string[] = [];
    const stream = { write: (s: string) => written.push(s), isTTY: true, columns: 80, rows: 24 };
    const tty = processTerminal(stream, {});
    tty.write('x');
    expect([tty.interactive, tty.color, tty.size(), written]).toEqual([true, true, { columns: 80, rows: 24 }, ['x']]);
    expect(processTerminal(stream, { NO_COLOR: '1' }).color).toBe(false);
    expect(processTerminal(stream, { TERM: 'dumb' }).interactive).toBe(false);
    const pipe = processTerminal({ write: () => true }, {});
    expect([pipe.interactive, pipe.size()]).toEqual([false, { columns: 100, rows: 30 }]);
  });
});
