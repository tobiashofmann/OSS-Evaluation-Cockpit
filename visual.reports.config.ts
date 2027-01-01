// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
import config from './playwright.config';

/**
 * The visual tests of `playwright.config.ts`, with the results for the Allure report of the website. The file name does
 * not contain "playwright", because the VS Code extension would list every test twice.
 */
export default defineConfig({
  ...config,
  // Name of the group in the report, next to the files of the unit tests.
  projects: [{ name: 'Visual tests' }],
  reporter: [['list'], ['allure-playwright', { resultsDir: 'reports/allure-results' }]],
});
