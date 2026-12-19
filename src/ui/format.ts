// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Formats an ISO timestamp as date and time in the given locale (e.g. "Oct 14, 2026, 10:32").
 * @param iso ISO date string
 * @param locale BCP 47 locale
 * @param withTime include the time
 */
export function formatDate(iso: string, locale: string, withTime = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(d);
}
