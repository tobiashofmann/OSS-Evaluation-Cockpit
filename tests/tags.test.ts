// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { aggregateStatus, allTags, canonicalTag, hasTag, isTag, normalizeTags, sameTag, summarizeTags } from '../src/core/tags';
import { ConfigError, validateConfigData, validateReposData } from '../src/core/validate';

describe('tag syntax', () => {
  it('accepts letters, digits, spaces and . _ & + - after a letter or digit, up to 40 characters', () => {
    for (const ok of ['Alpha', 'Team Blue', 'Abteilung Öffentlichkeit', 'R&D', 'v1.2_x+y-z', '7', 'x'.repeat(40)]) expect(isTag(ok), ok).toBe(true);
    for (const bad of ['', ' Alpha', 'Alpha ', '-x', 'a/b', 'a#b', 'x'.repeat(41), 42, undefined]) expect(isTag(bad), String(bad)).toBe(false);
  });

  it('cleans user input: trims, collapses spaces, drops empty entries and duplicates ignoring case', () => {
    expect(normalizeTags([' Alpha ', 'alpha', '', 'Team   Blue', 'ALPHA'])).toEqual(['Alpha', 'Team Blue']);
    expect(normalizeTags([])).toEqual([]);
  });

  it('rejects input that is not a list of valid tags or has more than 10 tags', () => {
    expect(normalizeTags('Alpha')).toBeUndefined();
    expect(normalizeTags([1])).toBeUndefined();
    expect(normalizeTags(['a/b'])).toBeUndefined();
    expect(normalizeTags(Array.from({ length: 11 }, (_, i) => `t${i}`))).toBeUndefined();
    expect(normalizeTags(Array.from({ length: 11 }, () => 'same'))).toEqual(['same']);
  });

  it('compares tags without case and keeps the spelling already in use', () => {
    expect(sameTag('Alpha', 'ALPHA')).toBe(true);
    expect(sameTag('Alpha', 'Alpine')).toBe(false);
    expect(canonicalTag(['Frontend', 'Backend'], 'frontend')).toBe('Frontend');
    expect(canonicalTag(['Frontend'], 'Ops')).toBe('Ops');
    expect(hasTag({ tags: ['Alpha'] }, 'alpha')).toBe(true);
    expect(hasTag({}, 'alpha')).toBe(false);
  });
});

describe('overall status of a tag (ADR-008)', () => {
  it('takes the worst status of the tested projects', () => {
    expect(aggregateStatus(['green', 'blue'])).toBe('blue');
    expect(aggregateStatus(['blue', 'yellow', 'green'])).toBe('yellow');
    expect(aggregateStatus(['green', 'red', 'yellow'])).toBe('red');
    expect(aggregateStatus(['green'])).toBe('green');
  });

  it('ignores projects that were not tested and is none only if none was tested', () => {
    expect(aggregateStatus(['none', 'green'])).toBe('green');
    expect(aggregateStatus(['none', 'none'])).toBe('none');
    expect(aggregateStatus([])).toBe('none');
  });

  it('summarizes every tag with its projects, status counts and overall status, sorted by name', () => {
    const tags = summarizeTags([
      { id: 'a', status: 'green', tags: ['Portal', 'Ops'] },
      { id: 'b', status: 'red', tags: ['portal'] },
      { id: 'c', status: 'none', tags: ['Ops'] },
      { id: 'd', status: 'yellow' },
    ]);
    expect(tags.map((x) => x.tag)).toEqual(['Ops', 'Portal']);
    expect(tags[0]).toMatchObject({ projectIds: ['a', 'c'], status: 'green', statusCounts: { green: 1, blue: 0, yellow: 0, red: 0, none: 1 } });
    expect(tags[1]).toMatchObject({ projectIds: ['a', 'b'], status: 'red' });
    expect(allTags([{ tags: ['b', 'A'] }, { tags: ['a'] }, {}])).toEqual(['A', 'b']);
  });
});

const config = validateConfigData(JSON.parse(await readFile('config/config.json', 'utf8')));

describe('tags in repos.json', () => {
  const repo = (tags: unknown) => ({ repos: [{ name: 'x', type: 'component', owner: 'o', repo: 'r', tags }] });

  it('accepts valid tags', () => {
    expect(validateReposData(repo(['Alpha', 'Team Öst']), config).repos[0]!.tags).toEqual(['Alpha', 'Team Öst']);
  });

  it('rejects invalid, duplicate and too many tags', () => {
    for (const tags of [['a/b'], ['A', 'A'], 'A', Array.from({ length: 11 }, (_, i) => `t${i}`)]) {
      expect(() => validateReposData(repo(tags), config), JSON.stringify(tags)).toThrow(ConfigError);
    }
  });
});
