// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Removes all generated artifacts: `npm run clean`.
 */
import { clean } from '../src/cli/clean';

try {
  const removed = await clean(process.cwd());
  console.log(removed.length ? `Removed: ${removed.join(', ')}` : 'Nothing to clean.');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
