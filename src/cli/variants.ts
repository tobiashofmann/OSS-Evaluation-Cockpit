// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Config } from '../core/types';
import { parseConfigText, validateVariantData } from '../core/validate';
import type { Variant } from '../core/variants';
import { writeFileAtomic } from './files';

/**
 * Folder of the variant files that belong to a config file: `variants/` next to `config.json`.
 * @param configPath path of config.json
 */
export function variantsDir(configPath: string): string {
  return join(dirname(resolve(configPath)), 'variants');
}

/**
 * Loads and validates all `*.json` / `*.yaml` / `*.yml` variants. A missing folder means no variants.
 * @param dir variants folder
 * @param config validated base config
 * @returns variants by id (file name without extension), sorted by id
 * @throws ConfigError for an invalid variant file
 */
export async function loadVariants(dir: string, config: Config): Promise<Map<string, Variant>> {
  let files: string[];
  try {
    files = (await readdir(dir)).filter((f) => /\.(json|ya?ml)$/.test(f));
    files.sort((a, b) => a.replace(/\.[^.]+$/, '').localeCompare(b.replace(/\.[^.]+$/, '')));
  } catch {
    return new Map();
  }
  const out = new Map<string, Variant>();
  for (const file of files) {
    const id = file.replace(/\.[^.]+$/, '');
    out.set(id, validateVariantData(id, parseConfigText(await readFile(join(dir, file), 'utf8'), file), config));
  }
  return out;
}

/**
 * Writes a variant file atomically (temp file, then rename).
 * @param dir variants folder (created if needed)
 * @param id variant id, already validated
 * @param variant variant content
 */
export async function saveVariant(dir: string, id: string, variant: Variant): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFileAtomic(join(dir, `${id}.json`), `${JSON.stringify({ $schema: '../variant.schema.json', ...variant }, null, 2)}\n`);
}

/**
 * Deletes a variant file.
 * @returns `true` if a file was removed
 */
export async function deleteVariant(dir: string, id: string): Promise<boolean> {
  try {
    await rm(join(dir, `${id}.json`));
    return true;
  } catch {
    return false;
  }
}
