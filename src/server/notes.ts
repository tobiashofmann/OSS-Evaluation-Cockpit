// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileAtomic } from '../cli/files';

/** Maximum size of a project note in characters. */
export const MAX_NOTES_LENGTH = 100_000;
/** Body limit in bytes of a request that saves notes: JSON needs up to six bytes per character (`\u0000`), plus the rest of the body. */
export const MAX_NOTES_BODY_BYTES = MAX_NOTES_LENGTH * 6 + 1024;

/**
 * Path of the notes file of a project: `<dataDir>/notes/<projectId>.md`. The id must already be validated.
 * @param dataDir result folder
 * @param projectId project id
 */
export const notesPath = (dataDir: string, projectId: string): string => join(dataDir, 'notes', `${projectId}.md`);

/**
 * Saves the notes of a project as a Markdown file (atomic write). Empty text removes the file.
 * @param dataDir result folder
 * @param projectId validated project id
 * @param markdown note text
 */
export async function saveNotes(dataDir: string, projectId: string, markdown: string): Promise<void> {
  const target = notesPath(dataDir, projectId);
  if (markdown.trim() === '') {
    await rm(target, { force: true });
    return;
  }
  await mkdir(join(dataDir, 'notes'), { recursive: true });
  await writeFileAtomic(target, markdown.endsWith('\n') ? markdown : `${markdown}\n`);
}

/** Removes the notes of a project (when the project is deleted). */
export async function removeNotes(dataDir: string, projectId: string): Promise<void> {
  await rm(notesPath(dataDir, projectId), { force: true });
}
