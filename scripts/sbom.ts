// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Writes the SBOMs to `reports/sbom/`: `npm run sbom` (both), `npm run sbom:prod`, `npm run sbom:dev`.
 */
import { relative } from 'node:path';
import { generateSboms, parseScopes } from '../src/cli/sbom';

try {
  const files = await generateSboms({ root: process.cwd(), outDir: 'reports/sbom', scopes: parseScopes(process.argv[2]) });
  for (const file of files) console.log(`${relative(process.cwd(), file.path)}: ${file.packages} packages`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
