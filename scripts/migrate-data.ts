// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Converts legacy project files (`data/projects/<id>.json`, all runs in one array) to the current layout:
 * `data/projects/<id>/index.json` plus one file per run (ADR-009). The old files are removed (Git keeps them).
 * Usage: `npm run migrate-data [-- <data folder>]`
 */
import { legacyProjectIds, migrateProject } from '../src/cli/storage';

const dir = process.argv[2] ?? 'data';
const ids = await legacyProjectIds(dir);
let converted = 0;
for (const id of ids) if (await migrateProject(dir, id)) converted++;
console.log(converted ? `Converted ${converted} project(s) in ${dir}/projects.` : `Nothing to convert in ${dir}/projects.`);
