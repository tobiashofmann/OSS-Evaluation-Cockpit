// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { isEntryPoint } from '../cli/entry';
import { createApp } from './app';

/**
 * Starts the local server flavor: `npm start` or `npm run serve` (`[-- --port 5174 --config f --repos f --data dir --dist dir]`). Listens on 127.0.0.1 only.
 * `npm start` builds the web app first, `npm run serve` serves the last build; during development use `npm run dev` with this server for the API.
 * @param argv arguments without node and script; `--port 0` picks a free port
 * @returns the listening server
 * @throws Error if the port cannot be used
 */
export async function main(argv: string[] = process.argv.slice(2)): Promise<Server> {
  const opt = (name: string, fallback: string): string => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1]! : fallback;
  };
  const port = Number(opt('port', '5174'));
  const app = createApp({
    configPath: resolve(opt('config', 'config/config.json')),
    reposPath: resolve(opt('repos', 'config/repos.json')),
    dataDir: resolve(opt('data', 'data')),
    distDir: resolve(opt('dist', 'dist')),
  });
  return new Promise((done, fail) => {
    // Express calls the callback also when listening fails, with the error as argument.
    const server = app.listen(port, '127.0.0.1', (error?: Error) => {
      if (error) return fail(error);
      console.log(`OSS Evaluation Cockpit (local server, write access): http://127.0.0.1:${(server.address() as AddressInfo).port}`);
      done(server);
    });
  });
}

if (isEntryPoint(import.meta.url)) void main();
