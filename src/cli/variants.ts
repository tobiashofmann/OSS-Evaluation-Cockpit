// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { Config } from '../core/types';
import { ConfigError, parseConfigText, validateVariantData } from '../core/validate';
import { RESERVED_VARIANT_IDS } from '../core/variants';
import type { Variant } from '../core/variants';
import { writeFileAtomic } from './files';

/** Extensions of variant files written by hand in YAML; the tool itself writes JSON. */
const YAML_EXTENSIONS = ['yaml', 'yml'] as const;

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
 * @throws ConfigError for an invalid variant file or a reserved file name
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
    if (RESERVED_VARIANT_IDS.has(id)) throw new ConfigError([`variant file "${file}": the id "${id}" is reserved; rename the file`]);
    out.set(id, validateVariantData(id, parseConfigText(await readFile(join(dir, file), 'utf8'), file), config));
  }
  return out;
}

/**
 * Writes a variant as `<id>.json`, atomically (temp file, then rename). A YAML file of the same variant is replaced:
 * it is removed after the JSON file is written, because two files with one id would hide the change.
 * @param dir variants folder (created if needed)
 * @param id variant id, already validated
 * @param variant variant content
 * @throws Error if the file cannot be written or the YAML file cannot be removed
 */
export async function saveVariant(dir: string, id: string, variant: Variant): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFileAtomic(join(dir, `${id}.json`), `${JSON.stringify({ $schema: '../variant.schema.json', ...variant }, null, 2)}\n`);
  for (const ext of YAML_EXTENSIONS) await rm(join(dir, `${id}.${ext}`), { force: true });
}

/**
 * Deletes a variant, whether it is stored as JSON or YAML.
 * @param dir variants folder
 * @param id variant id, already validated
 * @returns `true` if a file was removed, `false` if the variant has no file
 * @throws Error if a file exists but cannot be removed
 */
export async function deleteVariant(dir: string, id: string): Promise<boolean> {
  let removed = false;
  for (const ext of ['json', ...YAML_EXTENSIONS]) {
    try {
      await rm(join(dir, `${id}.${ext}`));
      removed = true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }
  return removed;
}
