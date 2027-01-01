// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { rename, rm, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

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

/**
 * Finds the file a request asks for, only inside a folder.
 * @param folder folder that is served
 * @param url path of the request below the folder, URL-encoded, with or without a query
 * @returns absolute path of the file, or `undefined` if it is outside the folder, not a file or does not exist
 */
export function servedFile(folder: string, url: string): string | undefined {
  const root = resolve(folder);
  try {
    const file = resolve(root, `.${decodeURIComponent(url.split('?')[0] ?? '')}`);
    // With the separator, so a folder next to it such as `data-old` does not match.
    return file.startsWith(root + sep) && statSync(file, { throwIfNoEntry: false })?.isFile() ? file : undefined;
  } catch {
    return undefined; // invalid encoding or an unusable path
  }
}
