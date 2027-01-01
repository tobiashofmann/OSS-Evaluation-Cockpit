// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';

// Fonts and drawing differ between macOS, Windows and Linux. Only the container gives the same screenshots everywhere.
if (!process.env.COCKPIT_VISUAL_TESTS) throw new Error('Run the visual tests with "npm run test:visual". They need the container.');

/** Visual regression tests, see ADR-019. */
export default defineConfig({
  testDir: 'tests/visual',
  outputDir: 'reports/visual/results',
  snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
  reporter: [['list'], ['html', { outputFolder: 'reports/visual/html', open: 'never' }]],
  fullyParallel: true,
  workers: 4,
  forbidOnly: true,
  timeout: 20_000,
  // A missing screenshot is an error; only the update command writes one.
  updateSnapshots: 'none',
  // An ARM and an Intel computer draw soft shadows with a difference of one color step; 0.02 allows just that.
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 0, threshold: 0.02 } },
  use: { browserName: 'chromium', viewport: { width: 1280, height: 1200 }, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light' },
});
