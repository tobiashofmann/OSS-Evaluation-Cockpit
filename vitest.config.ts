// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Keep the console reporters (and GitHub annotations in Actions) and also write a JUnit XML report for CI tools.
    reporters: [...configDefaults.reporters, 'junit'],
    outputFile: { junit: 'reports/junit.xml' },
    coverage: {
      provider: 'v8',
      include: ['src/core/**', 'src/rules/**', 'src/providers/**', 'src/cli/**', 'src/server/**', 'src/ui/data.ts', 'src/ui/api.ts', 'src/ui/logic.ts', 'src/ui/format.ts', 'src/ui/markdown.ts', 'src/ui/openTabs.ts', 'src/ui/state.ts'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
