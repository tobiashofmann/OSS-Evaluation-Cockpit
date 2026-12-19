// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { ProjectType } from './projectTypes';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse as parseYaml } from 'yaml';
import configSchema from '../../config/config.schema.json';
import reposSchema from '../../config/repos.schema.json';
import variantSchema from '../../config/variant.schema.json';
import { VARIANT_ID_PATTERN, mergeVariant } from './variants';
import type { Variant } from './variants';
import type { Config, Platform } from './types';
import { ConfigError } from './errors';
import { PUBLIC_TOKEN_VARIABLES, tokenVariable } from './tokens';

/** One entry of `repos.json` -> `repos`. */
export interface RepoEntry {
  name: string;
  /** How the project is used; decides which rules apply. */
  type: ProjectType;
  platform?: Platform;
  baseUrl?: string;
  owner: string;
  repo: string;
  npmPackage?: string;
  description?: string;
  /** Optional tags, e.g. development project or department (ADR-008). */
  tags?: string[];
  disabledRules?: string[];
  default?: Record<string, { result: boolean }>;
}

/** Parsed `repos.json`. */
export interface ReposFile {
  repos: RepoEntry[];
}

export { ConfigError };

// `strict: false` tolerates schema annotations such as `default`/`description` next to `$ref`.
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateConfig = ajv.compile(configSchema);
const validateRepos = ajv.compile(reposSchema);
const validateVariant = ajv.compile(variantSchema);

/**
 * Parses JSON or YAML text. YAML is a superset of JSON, so one parser handles both.
 * @param text file content
 * @param source file name used in error messages
 * @throws ConfigError on a syntax error
 */
export function parseConfigText(text: string, source: string): unknown {
  try {
    return parseYaml(text);
  } catch (e) {
    throw new ConfigError([`${source}: ${e instanceof Error ? e.message : String(e)}`]);
  }
}

function schemaProblems(errors: { instancePath: string; message?: string }[] | null | undefined, source: string): string[] {
  return (errors ?? []).map((e) => `${source}${e.instancePath || '/'}: ${e.message ?? 'invalid'}`);
}

/**
 * Validates `config.json` against its schema.
 * @param data parsed config
 * @returns the typed config
 * @throws ConfigError listing all violations
 */
export function validateConfigData(data: unknown): Config {
  if (!validateConfig(data)) throw new ConfigError(schemaProblems(validateConfig.errors, 'config'));
  return data as unknown as Config;
}

/**
 * Validates `repos.json` against its schema and cross-checks rule ids against the config:
 * `disabledRules` and `default` may only name rules that exist in `config.rules`.
 * @param data parsed repos file
 * @param config validated config
 * @returns the typed repos file
 * @throws ConfigError listing all violations
 */
export function validateReposData(data: unknown, config: Config): ReposFile {
  if (!validateRepos(data)) throw new ConfigError(schemaProblems(validateRepos.errors, 'repos'));
  const repos = data as unknown as ReposFile;
  const problems: string[] = [];
  repos.repos.forEach((r, i) => {
    const ids = [...(r.disabledRules ?? []), ...Object.keys(r.default ?? {})];
    for (const id of ids) if (!Object.hasOwn(config.rules, id)) problems.push(`repos/${i} (${r.name}): unknown rule "${id}"`);
  });
  if (problems.length) throw new ConfigError(problems);
  return repos;
}

/**
 * Checks that every host used in the repos has its token (see {@link tokenVariable}).
 * @param repos validated repos file
 * @param env environment (defaults to `process.env`); `token` for github.com, `gitlab_token` for gitlab.com,
 * `token__<host>` / `gitlab_token__<host>` for other hosts
 * @throws ConfigError naming the missing variables
 */
export function requireTokens(repos: ReposFile, env: Record<string, string | undefined> = process.env): void {
  const problems = new Set<string>();
  for (const repo of repos.repos) {
    const platform = repo.platform ?? 'github';
    const variable = tokenVariable(platform, repo.baseUrl);
    if (env[variable]) continue;
    problems.add(
      (PUBLIC_TOKEN_VARIABLES as readonly string[]).includes(variable)
        ? `Missing environment variable "${variable}" for ${platform === 'github' ? 'GitHub' : 'GitLab'} repos (set it in the environment or .env, or store it in the macOS Keychain with "npm run token -- set ${platform}")`
        : `Missing environment variable "${variable}" for the repos on ${repo.baseUrl} (set it in the environment or .env; a token is only sent to its own host)`,
    );
  }
  if (problems.size) throw new ConfigError([...problems]);
}

/**
 * Validates a variant file and fills defaults. Rule ids must exist in the config, and the thresholds, applied to the
 * config, must match its schema.
 * @param id variant id (file name without extension)
 * @param data parsed variant file
 * @param config validated base config
 * @returns the typed variant with defaults (tolerances 0, no overrides, no linked projects)
 * @throws ConfigError listing all violations
 */
export function validateVariantData(id: string, data: unknown, config: Config): Variant {
  const problems: string[] = [];
  if (!VARIANT_ID_PATTERN.test(id)) problems.push(`variant id "${id}" must be lower-case letters, digits and single hyphens`);
  if (!validateVariant(data)) problems.push(...schemaProblems(validateVariant.errors, `variant ${id}`));
  if (problems.length) throw new ConfigError(problems);
  const v = data as Partial<Variant>;
  for (const rule of Object.keys(v.rules ?? {})) if (!Object.hasOwn(config.rules, rule)) problems.push(`variant ${id}: unknown rule "${rule}"`);
  if (problems.length) throw new ConfigError(problems);
  // The base config is valid, so every violation of the merged one comes from the overrides.
  if (!validateConfig(mergeVariant(config, { rules: v.rules ?? {} }))) throw new ConfigError(schemaProblems(validateConfig.errors, `variant ${id}`));
  return { name: v.name!, description: v.description, infoTolerance: v.infoTolerance ?? 0, optionalTolerance: v.optionalTolerance ?? 0, rules: v.rules ?? {}, projects: v.projects ?? [] };
}
