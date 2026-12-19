// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

/** Serves `data/` at `/data` in dev and copies it to `dist/data` on build (the result files are static JSON, see ADR-002). */
function resultData(): Plugin[] {
  return [
    {
      name: 'serve-data',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use('/data', (req, res, next) => {
          const file = resolve('data', `.${decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/')}`);
          if (!file.startsWith(resolve('data')) || !existsSync(file)) return next();
          res.setHeader('content-type', 'application/json');
          res.end(readFileSync(file));
        });
      },
    },
    {
      name: 'copy-data',
      apply: 'build',
      closeBundle() {
        if (existsSync('data')) cpSync('data', 'dist/data', { recursive: true });
      },
    },
  ];
}

export default defineConfig({
  plugins: [
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('ui5-') } } }),
    ...resultData(),
  ],
  // Relative base so the build works under any GitHub Pages path.
  base: './',
  // `npm run dev:server` provides the write API (local server flavor); without it the app is read-only.
  server: { proxy: { '/api': 'http://127.0.0.1:5174' } },
});
