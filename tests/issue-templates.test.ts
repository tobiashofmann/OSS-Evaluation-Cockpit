// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Field {
  type: string;
  id?: string;
  attributes: { options?: string[]; default?: number };
  validations?: { required?: boolean };
}
interface RepoSchema {
  $defs: { repo: { required: string[]; properties: Record<string, { enum?: string[]; default?: string }> } };
}

describe('issue template "Add a project"', () => {
  const form = parse(readFileSync('.github/ISSUE_TEMPLATE/add-project.yml', 'utf8')) as { body: Field[] };
  const { required, properties } = (JSON.parse(readFileSync('config/repos.schema.json', 'utf8')) as RepoSchema).$defs.repo;
  const fields = form.body.filter((f) => f.type !== 'markdown');
  const field = (id: string): Field | undefined => fields.find((f) => f.id === id);

  it('requires every value that repos.json requires, and asks only for values it knows', () => {
    for (const id of required) expect(field(id)?.validations?.required, id).toBe(true);
    for (const f of fields) expect(Object.keys(properties)).toContain(f.id);
  });

  it('keeps the tags optional', () => {
    expect(field('tags')).toBeDefined();
    expect(field('tags')!.validations?.required ?? false).toBe(false);
  });

  it('offers the types and platforms of the schema, with the default platform selected', () => {
    expect(field('type')!.attributes.options).toEqual(properties.type!.enum);
    const platform = field('platform')!.attributes;
    expect(platform.options).toEqual(properties.platform!.enum);
    expect(platform.options![platform.default!]).toBe(properties.platform!.default);
  });
});
