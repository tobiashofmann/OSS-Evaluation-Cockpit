// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { setLanguage } from '@ui5/webcomponents-base/dist/config/Language.js';
import { createI18n } from 'vue-i18n';
import de from './de';
import en from './en';
import type { RuleReason } from '../../core/types';
import ptBR from './pt-BR';
import ruleEn from './ruleTexts.en';
import ruleDe from './ruleTexts.de';
import ruleBr from './ruleTexts.pt-BR';

/** Supported UI languages. */
export const LOCALES = ['en', 'de', 'pt-BR'] as const;
export type Locale = (typeof LOCALES)[number];

const STORAGE_KEY = 'cockpit.locale';
const RULE_TEXTS: Record<Locale, Readonly<Record<string, readonly [string, string, string]>>> = { en: ruleEn, de: ruleDe, 'pt-BR': ruleBr };

/**
 * Picks the initial locale: stored choice, else the browser language (`de*`, `pt*`), else English.
 * @param stored value from localStorage
 * @param languages browser languages in order of preference
 */
export function detectLocale(stored: string | null, languages: readonly string[]): Locale {
  if ((LOCALES as readonly string[]).includes(stored ?? '')) return stored as Locale;
  for (const l of languages) {
    const lang = l.toLowerCase();
    if (lang.startsWith('de')) return 'de';
    if (lang.startsWith('pt')) return 'pt-BR';
    if (lang.startsWith('en')) return 'en';
  }
  return 'en';
}

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage may be blocked
  }
}

/** Application i18n instance. English is the source and fallback language. */
export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, de, 'pt-BR': ptBR },
});

/**
 * Switches the UI language: vue-i18n, the `lang` attribute, UI5 internal texts, and optionally the stored preference.
 * @param locale target locale
 * @param persist remember the choice (only for explicit user choices, not for auto-detection)
 * @returns resolves when UI5 has loaded the texts of the language
 */
export async function applyLocale(locale: Locale, persist = true): Promise<void> {
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      /* storage may be blocked */
    }
  }
  await setLanguage(locale);
}

/**
 * Applies the initial locale from storage or the browser. Must finish before any UI5 component module is loaded,
 * otherwise components are defined with the wrong language and fail to render (missing i18n bundle).
 */
export function initLocale(): Promise<void> {
  return applyLocale(detectLocale(readStored(), navigator.languages ?? [navigator.language]), false);
}

/**
 * Localized title and description of a built-in rule; plugin rules fall back to the text from the result file.
 * @param id rule id, e.g. `rule5`
 * @param locale current locale
 * @param fallback text stored with the result
 */
export function ruleText(id: string, locale: string, fallback: { title: string; description: string }): { title: string; description: string } {
  const texts = RULE_TEXTS[locale as Locale] as Readonly<Record<string, readonly [string, string, string]>> | undefined;
  const entry = texts && Object.hasOwn(texts, id) ? texts[id] : undefined;
  return entry ? { title: entry[0], description: entry[1] } : fallback;
}

/**
 * What to do to fulfil a built-in rule, as a short task; plugin rules have none and show their title.
 * @param id rule id, e.g. `rule5`
 * @param locale current locale
 * @param fallback text for rules without a task
 */
export function ruleTask(id: string, locale: string, fallback: string): string {
  const texts = RULE_TEXTS[locale as Locale] as (typeof RULE_TEXTS)[Locale] | undefined;
  return texts && Object.hasOwn(texts, id) ? texts[id]![2] : fallback;
}

/**
 * Localized reason of a rule result; a reason without a translation (plugin rules) shows its English text.
 * @param reason reason stored with the result
 */
export function reasonText(reason: RuleReason): string {
  const key = `reason.${reason.key}`;
  return reason.key !== undefined && i18n.global.te(key, 'en') ? i18n.global.t(key, reason.params ?? {}) : reason.text;
}
