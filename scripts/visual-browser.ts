// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/** Starts the browser of the visual tests in a container. Playwright calls this, see `playwright.config.ts`. */
import { runBrowser } from '../src/cli/visualTests';

try {
  process.exitCode = await runBrowser(process.cwd(), process.env.COCKPIT_BROWSER_PATH);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
