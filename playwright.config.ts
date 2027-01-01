// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
import { BROWSER_PORT } from './src/cli/visualTests';

/** Visual regression tests, see ADR-019. The same for the terminal, VS Code and GitHub. */
export default defineConfig({
  testDir: 'tests/visual',
  outputDir: 'reports/visual/results',
  // One set of screenshots for every operating system, because the browser always runs in the same Linux container.
  snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
  reporter: [['list'], ['html', { outputFolder: 'reports/visual/html', open: 'never' }]],
  globalSetup: './tests/visual/build.ts',
  webServer: {
    command: 'npx tsx scripts/visual-browser.ts',
    url: `http://127.0.0.1:${BROWSER_PORT}`,
    reuseExistingServer: true,
    // Podman opens the port before the server listens, and a request sent in between never gets an answer.
    wait: { stdout: /Listening on/ },
    // The first start downloads the image (about 1 GB).
    timeout: 600_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    stdout: 'ignore',
    stderr: 'pipe',
  },
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  // A missing screenshot is an error; only the update command writes one.
  updateSnapshots: 'none',
  // An ARM and an Intel computer draw soft shadows with a difference of one color step; 0.02 allows just that.
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 0, threshold: 0.02 } },
  use: {
    connectOptions: { wsEndpoint: `ws://127.0.0.1:${BROWSER_PORT}/` },
    browserName: 'chromium', viewport: { width: 1280, height: 1200 }, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light',
  },
});
