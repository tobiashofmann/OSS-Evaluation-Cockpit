// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Visual tests of the built app in a container: `npm run test:visual`, `npm run test:visual:update` for new screenshots.
 */
import { runVisualTests } from '../src/cli/visualTests';

try {
  const user = process.platform === 'linux' ? `${process.getuid!()}:${process.getgid!()}` : undefined;
  process.exitCode = await runVisualTests({ root: process.cwd(), args: process.argv.slice(2), user });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
