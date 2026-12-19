// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Progress view of `npm run evaluate`. On a terminal the running project is redrawn in place, grouped by rule state;
 * a finished project shrinks to one summary line. Without a terminal (CI logs) one line per finished rule is written.
 */
import { DEFAULT_VARIANT_NAME } from '../core/variants';
import type { RuleEvent, RuleState } from '../core/engine';
import type { Status } from '../core/status';
import type { EvaluationEvent } from './evaluate';

/** Where the reporter writes to. */
export interface Terminal {
  write(text: string): void;
  /** `true` if lines can be redrawn in place. */
  interactive: boolean;
  color: boolean;
  size(): { columns: number; rows: number };
}

type Color = 'bold' | 'dim' | 'red' | 'green' | 'yellow' | 'blue' | 'cyan';
const CODES: Record<Color, number> = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, blue: 34, cyan: 36 };
const STATUS_COLOR: Record<Status, Color> = { green: 'green', red: 'red', yellow: 'yellow', blue: 'blue', none: 'dim' };
const LABEL: Record<RuleState, string> = { running: 'running', passed: 'passed', failed: 'failed', error: 'failed to run', skipped: 'skipped', waiting: 'waiting' };
const STATE_COLOR: Record<RuleState, Color> = { running: 'cyan', passed: 'green', failed: 'red', error: 'yellow', skipped: 'dim', waiting: 'dim' };
/** Order of the groups in the live view. */
const GROUPS: readonly RuleState[] = ['running', 'passed', 'failed', 'error', 'skipped', 'waiting'];
const LABEL_WIDTH = 14;
const INDENT = 2 + LABEL_WIDTH + 4;

/** A line of output with an optional color for the whole line. */
export interface Line {
  text: string;
  color?: Color;
}

/** A rule of the running project. */
export interface RuleRow extends RuleEvent {
  /** Clock time at which the rule started, for the elapsed seconds. */
  startedAt?: number;
}

/** The running project. */
export interface ProjectView {
  index: number;
  total: number;
  project: string;
  variantName: string;
  startedAt: number;
  rules: Map<string, RuleRow>;
}

/** Removes control characters, so messages from an API cannot move the cursor or add lines. */
const clean = (text: string): string => text.replace(/\p{Cc}+/gu, ' ');
const duration = (ms: number): string => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};
const variantSuffix = (name: string): string => (name === DEFAULT_VARIANT_NAME ? '' : ` (${name})`);
/** Project name, with the variant unless it is the default one. */
const projectLabel = (p: { project: string; variantName: string }): string => clean(`${p.project}${variantSuffix(p.variantName)}`);
/** `[ 8/17]`: the position is padded, so what follows starts in the same column on every line. */
const position = (index: number, total: number): string => `[${String(index).padStart(String(total).length)}/${total}]`;

/** The result columns of a finished project; every column has a fixed width. */
function resultColumns(status: Status, counts: { passed: number; failed: number; errors: number }, skipped: number, notEvaluated: boolean): string {
  const cell = (n: number): string => String(n).padStart(2);
  const text = `${cell(counts.passed)} passed, ${cell(counts.failed - counts.errors)} failed, ${cell(counts.errors)} failed to run, ${cell(skipped)} skipped`;
  return `${status.padEnd('yellow'.length)}  ${notEvaluated ? 'not evaluated'.padEnd(text.length) : text}`;
}

/** Joins words into lines of at most `width` characters. */
function wrap(words: readonly string[], width: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Counts the rules: completed, running and total (rules that are skipped before the start are not counted). */
export function ruleCounter(rules: Iterable<RuleRow>): { completed: number; running: number; total: number } {
  const counter = { completed: 0, running: 0, total: 0 };
  for (const rule of rules) {
    // A rule skipped without ever running does not apply; one skipped by its precondition is completed.
    if (rule.state === 'skipped' && rule.startedAt === undefined) continue;
    counter.total++;
    if (rule.state === 'running') counter.running++;
    else if (rule.state !== 'waiting') counter.completed++;
  }
  return counter;
}

/** How much space a group may take: one line per rule, a list of ids, or only the number. */
type Detail = 'rows' | 'ids' | 'count';

function groupLines(state: RuleState, rules: readonly RuleRow[], detail: Detail, now: number, width: number): Line[] {
  if (rules.length === 0) return [];
  const head = `  ${LABEL[state].padEnd(LABEL_WIDTH)}${String(rules.length).padStart(2)}  `;
  let entries: string[] = [];
  if (detail === 'rows') {
    entries = rules.map((r) => {
      const note = state === 'running' ? ` (${duration(now - (r.startedAt ?? now))})` : r.note ? `: ${r.note}` : '';
      return clean(`${r.id.padEnd(6)} ${r.title}${note}`);
    });
  } else if (detail === 'ids') {
    entries = wrap(rules.map((r) => r.id), Math.max(width - INDENT, 8));
  }
  if (entries.length === 0) return [{ text: head.trimEnd(), color: STATE_COLOR[state] }];
  return entries.map((entry, i) => ({ text: `${i === 0 ? head : ' '.repeat(head.length)}${entry}`, color: STATE_COLOR[state] }));
}

/**
 * The live view of the running project. If it does not fit into `rows`, groups are shortened, least important first,
 * and the rest is cut.
 * @param view the running project
 * @param completed number of finished project runs
 * @param now clock time
 * @param size terminal size
 */
export function renderProject(view: ProjectView, completed: number, now: number, size: { columns: number; rows: number }): Line[] {
  const rules = [...view.rules.values()];
  const counter = ruleCounter(rules);
  const header: Line[] = [
    { text: clean(`[${view.index}/${view.total}] ${view.project}${variantSuffix(view.variantName)}  ${duration(now - view.startedAt)}`), color: 'bold' },
    { text: `  rules ${counter.completed}/${counter.running}/${counter.total}  (completed/running/total)` },
  ];
  const footer: Line = { text: `projects ${completed}/1/${view.total}  (completed/running/total)`, color: 'bold' };
  const detail: Record<RuleState, Detail> = { running: 'rows', passed: 'ids', failed: 'rows', error: 'rows', skipped: 'ids', waiting: 'ids' };
  const build = (): Line[] => GROUPS.flatMap((state) => groupLines(state, rules.filter((r) => r.state === state), detail[state], now, size.columns - 1));
  const available = Math.max(size.rows - 1 - header.length - 1, 1);
  const shorten: [RuleState, Detail][] = [['waiting', 'count'], ['skipped', 'count'], ['passed', 'count'], ['error', 'ids'], ['failed', 'ids']];
  let body = build();
  for (const [state, level] of shorten) {
    if (body.length <= available) break;
    detail[state] = level;
    body = build();
  }
  if (body.length > available) body = [...body.slice(0, available - 1), { text: `  … ${body.length - available + 1} more lines`, color: 'dim' }];
  return [...header, ...body, footer];
}

/** Writes the progress of an evaluation run. */
export class ProgressReporter {
  private view?: ProjectView;
  private drawn = 0;
  private completed = 0;
  /** Width of the project column in the summary lines: the longest name of the run. */
  private nameWidth = 0;
  private startedAt?: number;
  private readonly statuses = new Map<Status, number>();

  /**
   * @param terminal output target
   * @param now clock in milliseconds
   */
  constructor(
    private readonly terminal: Terminal,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Processes an event of the run. */
  handle(event: EvaluationEvent): void {
    this.startedAt ??= this.now();
    if (event.type === 'run-start') this.nameWidth = Math.max(0, ...event.projects.map((p) => projectLabel(p).length));
    else if (event.type === 'project-start') this.start(event);
    else if (event.type === 'rule') this.rule(event.rule);
    else this.done(event);
  }

  /** Writes a message; on a terminal it appears above the live view. */
  log(message: string): void {
    this.clear();
    this.print([{ text: clean(message) }], false);
    this.draw();
  }

  /** Redraws the live view, so elapsed times keep moving. */
  tick(): void {
    this.clear();
    this.draw();
  }

  /** Writes the totals of the run. */
  finish(): void {
    this.clear();
    this.view = undefined;
    const byStatus = (['green', 'yellow', 'red', 'blue', 'none'] as const)
      .filter((s) => this.statuses.has(s))
      .map((s) => `${this.statuses.get(s)} ${s === 'none' ? 'not evaluated' : s}`);
    const time = duration(this.now() - (this.startedAt ?? this.now()));
    this.print([{ text: `Done: ${this.completed} project run(s) in ${time}${byStatus.length ? `: ${byStatus.join(', ')}` : ''}`, color: 'bold' }], false);
  }

  private start(event: Extract<EvaluationEvent, { type: 'project-start' }>): void {
    this.view = { index: event.index, total: event.total, project: event.project, variantName: event.variantName, startedAt: this.now(), rules: new Map() };
    if (this.terminal.interactive) this.tick();
    else this.print([{ text: `${position(event.index, event.total)} ${projectLabel(event)}`, color: 'bold' }], false);
  }

  private rule(rule: RuleEvent): void {
    if (!this.view) return;
    const previous = this.view.rules.get(rule.id);
    const startedAt = rule.state === 'running' ? this.now() : previous?.startedAt;
    this.view.rules.set(rule.id, { ...rule, ...(startedAt === undefined ? {} : { startedAt }) });
    // All waiting rules arrive at once; the view is drawn when the first one starts.
    if (this.terminal.interactive) {
      if (rule.state !== 'waiting' && !(rule.state === 'skipped' && !previous)) this.tick();
    } else if (rule.state !== 'waiting' && rule.state !== 'running') {
      const c = ruleCounter(this.view.rules.values());
      const text = `  rules ${c.completed}/${c.running}/${c.total}  ${LABEL[rule.state].padEnd(LABEL_WIDTH)}${rule.id} ${rule.title}${rule.note ? `: ${rule.note}` : ''}`;
      this.print([{ text: clean(text), color: STATE_COLOR[rule.state] }], false);
    }
  }

  private done(event: Extract<EvaluationEvent, { type: 'project-done' }>): void {
    this.clear();
    this.completed++;
    this.statuses.set(event.status, (this.statuses.get(event.status) ?? 0) + 1);
    const skipped = [...(this.view?.rules.values() ?? [])].filter((r) => r.state === 'skipped').length;
    const time = duration(this.now() - (this.view?.startedAt ?? this.now()));
    const columns = resultColumns(event.status, event.counts, skipped, event.error !== undefined);
    const line = `${position(event.index, event.total)} ${projectLabel(event).padEnd(this.nameWidth)}  ${columns}  (${time.padStart(3)})`;
    const counter = this.terminal.interactive ? '' : `  projects ${String(this.completed).padStart(String(event.total).length)}/0/${event.total}`;
    // The reason comes last, so its length does not move any column.
    const text = `${line}${counter}${event.error ? `  ${event.error}` : ''}`;
    this.view = undefined;
    this.print([{ text: clean(text), color: STATUS_COLOR[event.status] }], false);
  }

  private clear(): void {
    if (this.drawn > 0) this.terminal.write(`\u001b[${this.drawn}A\u001b[0J`);
    this.drawn = 0;
  }

  private draw(): void {
    if (!this.terminal.interactive || !this.view) return;
    const lines = renderProject(this.view, this.completed, this.now(), this.terminal.size());
    this.print(lines, true);
    this.drawn = lines.length;
  }

  /** Writes lines; redrawn lines are cut to the terminal width, because a wrapped line would break the redraw. */
  private print(lines: readonly Line[], cut: boolean): void {
    const width = this.terminal.size().columns - 1;
    for (const line of lines) {
      const text = cut && line.text.length > width ? `${line.text.slice(0, width - 1)}…` : line.text;
      this.terminal.write(`${this.terminal.color && line.color ? `\u001b[${CODES[line.color]}m${text}\u001b[0m` : text}\n`);
    }
  }
}

/**
 * The terminal of the process. `NO_COLOR` turns colors off, a pipe or `TERM=dumb` the redrawing.
 * @param stream standard output
 * @param env environment variables
 */
export function processTerminal(
  stream: { write(text: string): unknown; isTTY?: boolean; columns?: number; rows?: number },
  env: Record<string, string | undefined>,
): Terminal {
  const interactive = Boolean(stream.isTTY) && env.TERM !== 'dumb';
  return {
    write: (text) => void stream.write(text),
    interactive,
    color: interactive && !env.NO_COLOR,
    size: () => ({ columns: stream.columns || 100, rows: stream.rows || 30 }),
  };
}
