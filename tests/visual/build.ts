// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { execSync } from 'node:child_process';
import { buildIsOutdated } from '../../src/cli/visualTests';

/** Builds the app before the tests if the source has changed since the last build. Types are checked by the lint command. */
export default async function build(): Promise<void> {
  if (await buildIsOutdated('.')) execSync('npx vite build', { stdio: 'inherit' });
}
