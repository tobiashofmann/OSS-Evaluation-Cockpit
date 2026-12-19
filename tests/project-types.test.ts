// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { PROJECT_TYPES, appliesToProjectType, isProjectType, withKnownRuleTypes, withKnownType } from '../src/core/projectTypes';

describe('project types', () => {
  it('knows component, tooling and guidance', () => {
    expect(PROJECT_TYPES).toEqual(['component', 'tooling', 'guidance']);
    expect(PROJECT_TYPES.every(isProjectType)).toBe(true);
    for (const v of ['', 'Component', 'development', undefined, 1]) expect(isProjectType(v)).toBe(false);
  });

  it('applies a rule without types to all projects, otherwise only to the listed types', () => {
    expect(appliesToProjectType({}, 'guidance')).toBe(true);
    expect(appliesToProjectType({ projectTypes: ['component', 'tooling'] }, 'tooling')).toBe(true);
    expect(appliesToProjectType({ projectTypes: ['component'] }, 'tooling')).toBe(false);
    expect(appliesToProjectType({ projectTypes: ['component'] }, 'guidance')).toBe(false);
    expect(appliesToProjectType({ projectTypes: ['component'] }, undefined)).toBe(true);
  });

  it('drops a type this version does not know from stored data', () => {
    const old = { name: 'a', type: 'development' };
    expect(withKnownType(old)).toEqual({ name: 'a' });
    expect(old.type).toBe('development');
    const current = { name: 'b', type: 'tooling' };
    expect(withKnownType(current)).toBe(current);
    expect(withKnownType({ name: 'c' } as { name: string; type?: string })).toEqual({ name: 'c' });
  });

  it('drops the types of a stored rule if one is unknown', () => {
    expect(withKnownRuleTypes({ prio: 1, projectTypes: ['development'] })).toEqual({ prio: 1 });
    expect(withKnownRuleTypes({ projectTypes: ['component', 'development'] })).toEqual({});
    const current = { projectTypes: ['component', 'tooling'] };
    expect(withKnownRuleTypes(current)).toBe(current);
    const open = {} as { projectTypes?: string[] };
    expect(withKnownRuleTypes(open)).toBe(open);
  });
});
