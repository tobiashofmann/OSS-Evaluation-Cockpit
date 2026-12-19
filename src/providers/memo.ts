// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0

/** Returns the pending or successful result of a key, or loads it. */
export type Memo = <T>(key: string, load: () => Promise<T>) => Promise<T>;

/**
 * Creates a cache for the requests several rules share. Callers that ask while a request runs share it. A failed
 * request is forgotten, so a later rule or variant tries again instead of repeating a temporary error.
 */
export function createMemo(): Memo {
  const cache = new Map<string, Promise<unknown>>();
  return <T>(key: string, load: () => Promise<T>): Promise<T> => {
    let hit = cache.get(key) as Promise<T> | undefined;
    if (!hit) {
      hit = load();
      cache.set(key, hit);
      hit.catch(() => cache.delete(key));
    }
    return hit;
  };
}
