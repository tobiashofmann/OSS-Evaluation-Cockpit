// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { useRouter } from 'vue-router';
import { rowTarget } from '../logic';

/**
 * Opens the target of a clicked table row. UI5 fires `row-click` on the table, not on the row: bind the returned
 * handler as `@row-click` of the `ui5-table` and give each interactive row a `data-to` route.
 * @returns the event handler for the table
 */
export function useRowNavigation(): (event: Event) => void {
  const router = useRouter();
  return (event) => {
    const to = rowTarget(event);
    if (to) void router.push(to);
  };
}
