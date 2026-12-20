// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import de from '../src/ui/i18n/de';
import en from '../src/ui/i18n/en';
import ptBR from '../src/ui/i18n/pt-BR';
import ruleDe from '../src/ui/i18n/ruleTexts.de';
import ruleEn from '../src/ui/i18n/ruleTexts.en';
import ruleBr from '../src/ui/i18n/ruleTexts.pt-BR';
import { detectLocale, i18n, reasonText, ruleTask, ruleText } from '../src/ui/i18n';
import { themeName } from '../src/ui/theme';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
const flat = (o: object, prefix = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? flat(v, `${prefix}${k}.`) : [[`${prefix}${k}`, String(v)] as [string, string]]));

describe('locales', () => {
  it('provide the same keys and the same placeholders as English', () => {
    expect(keys(de)).toEqual(keys(en));
    expect(keys(ptBR)).toEqual(keys(en));
    const enMap = new Map(flat(en));
    for (const locale of [de, ptBR]) for (const [k, v] of flat(locale)) expect(placeholders(v), k).toEqual(placeholders(enMap.get(k)!));
  });
  it('never name a rule type like a project status', () => {
    for (const { prio, status } of [en, de, ptBR]) for (const type of Object.values(prio)) expect(Object.values(status)).not.toContain(type);
  });
  it('translate every built-in rule and keep English in config/config.json', () => {
    const cfg = JSON.parse(readFileSync('config/config.json', 'utf8')) as { rules: Record<string, { title: string; description: string }> };
    for (const t of [ruleEn, ruleDe, ruleBr]) expect(Object.keys(t)).toEqual(Object.keys(cfg.rules));
    for (const [id, [title, description]] of Object.entries(ruleEn)) expect(cfg.rules[id], id).toMatchObject({ title, description });
  });
});

describe('detectLocale', () => {
  it('prefers a stored valid choice, then browser languages, else English', () => {
    expect(detectLocale('de', ['en'])).toBe('de');
    expect(detectLocale('xx', ['pt-PT'])).toBe('pt-BR');
    expect(detectLocale(null, ['fr', 'de-AT'])).toBe('de');
    expect(detectLocale(null, ['en-GB'])).toBe('en');
    expect(detectLocale(null, ['fr'])).toBe('en');
    expect(detectLocale(null, [])).toBe('en');
  });
});

describe('ruleText', () => {
  const fallback = { title: 'T', description: 'D' };
  it('localizes built-in rules and falls back for plugin rules and unknown locales', () => {
    expect(ruleText('rule1', 'de', fallback).title).toBe('Anzahl der Branches');
    expect(ruleText('rule39', 'pt-BR', fallback).title).toContain('segurança');
    expect(ruleText('my-rule', 'de', fallback)).toBe(fallback);
    expect(ruleText('rule36', 'en', fallback).title).toBe('Private vulnerability reporting');
    expect(ruleText('rule99', 'de', fallback)).toBe(fallback); // unknown id: removed or plugin rule
    expect(ruleText('toString', 'de', fallback)).toBe(fallback);
    expect(ruleText('rule1', 'fr', fallback)).toBe(fallback);
  });
});

describe('ruleTask', () => {
  it('gives every built-in rule a task and a complexity, and plugin rules their title', () => {
    const { rules } = JSON.parse(readFileSync('config/config.json', 'utf8')) as { rules: Record<string, { complexity?: string }> };
    for (const [id, rule] of Object.entries(rules)) {
      expect(['low', 'medium', 'high'], id).toContain(rule.complexity);
      for (const locale of ['en', 'de', 'pt-BR']) expect(ruleTask(id, locale, ''), id).not.toBe('');
    }
    expect(ruleTask('rule25', 'de', 'T')).toBe('Issue-Template anlegen');
    expect(ruleTask('my-rule', 'de', 'T')).toBe('T');
    expect(ruleTask('rule1', 'fr', 'T')).toBe('T');
  });
});

describe('themeName', () => {
  it('maps preference and system setting', () => {
    expect(themeName('light', true)).toBe('sap_horizon');
    expect(themeName('dark', false)).toBe('sap_horizon_dark');
    expect(themeName('auto', true)).toBe('sap_horizon_dark');
    expect(themeName('auto', false)).toBe('sap_horizon');
  });
});

describe('reasonText', () => {
  it('translates a known reason and shows the stored text of others', () => {
    const reason = { text: 'english', key: 'maintainersNamed', params: { found: 1, min: 2, days: 180, names: 'alice' } };
    i18n.global.locale.value = 'de';
    expect(reasonText(reason)).toBe('1 von 2 nötigen aktiven Maintainern in 180 Tagen: alice');
    i18n.global.locale.value = 'en';
    expect(reasonText(reason)).toBe('1 of 2 needed active maintainers in 180 days: alice');
    expect(reasonText({ text: '3 of 10 stars' })).toBe('3 of 10 stars');
    expect(reasonText({ text: 'from a plugin', key: 'unknown' })).toBe('from a plugin');
  });
});
