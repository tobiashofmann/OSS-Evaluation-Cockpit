// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';

/**
 * Writes a text file atomically: a temp file with a unique name, then rename. Two writers of the same file therefore
 * never share a temp file; the later rename wins. The folder must exist.
 * @param path target file
 * @param text content
 * @throws Error if the file cannot be written; no temp file is left behind
 */
export async function writeFileAtomic(path: string, text: string): Promise<void> {
  const tmp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, text);
    await rename(tmp, path);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
}
