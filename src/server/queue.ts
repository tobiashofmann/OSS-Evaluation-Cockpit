// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0

/** Runs a task after all tasks added before it have finished. */
export type Queue = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * Creates a queue that runs asynchronous tasks one after the other, in the order they were added. A failed task does
 * not stop the following ones.
 */
export function createQueue(): Queue {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const next = last.then(task);
    last = next.catch(() => undefined);
    return next;
  };
}
