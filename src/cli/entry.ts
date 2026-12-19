// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Whether a module is the script Node was started with, so that it should run its command. Compares file URLs, which
 * encode spaces and other characters of a path, and resolves links like Node does for the module URL.
 * @param moduleUrl `import.meta.url` of the module
 * @param scriptPath started script, default `process.argv[1]`
 */
export function isEntryPoint(moduleUrl: string, scriptPath: string | undefined = process.argv[1]): boolean {
  if (!scriptPath) return false;
  try {
    return moduleUrl === pathToFileURL(realpathSync(scriptPath)).href;
  } catch {
    return false;
  }
}
