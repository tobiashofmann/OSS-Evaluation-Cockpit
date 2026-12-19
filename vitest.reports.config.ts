// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from 'vitest/config';
import base from './vitest.config';

/** The tests of `vitest.config.ts`, with the results for the Allure report and the HTML coverage of the website. */
export default defineConfig({
  test: {
    ...base.test,
    reporters: ['default', ['allure-vitest/reporter', { resultsDir: 'reports/allure-results' }]],
    coverage: { ...base.test!.coverage, reporter: ['text-summary', 'html'], reportsDirectory: 'reports/site/coverage' },
  },
});
