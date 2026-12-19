# ADR-007: Two flavors, local server with write access and a read-only static site

- Status: accepted
- Date: 2026-11-04

## Context
The screen mocks (`design/screen-mocks.html`) contain write actions: add, edit and delete projects, run tests, save variants. GitHub Pages is static, so it cannot offer them (ADR-002).

## Decision
- **One build, two flavors.** The web app asks `GET api/capabilities` at start-up. Only the local server answers with JSON `{ write: true }`; GitHub Pages (404), a dev server (HTML fallback) or a network error mean read-only. Write buttons and the Test Project screen appear only with the server.
- **Read-only flavor:** the static build plus `data/` on GitHub Pages. It shows every screen, but has no editing.
- **Local server flavor** (`npm run serve`, Express in `src/server`): serves `dist/` and the live `data/` folder and offers a write API under `/api` (projects, variants, evaluation jobs). It edits `config/repos.json` and `config/variants/*.json`, runs `runEvaluation` in-process and writes the same result files the CI runner writes.
- **Security of the server:**
  - Listens on `127.0.0.1` only; requests with a foreign `Host` or `Origin` are rejected; bodies must be JSON and are size-limited.
  - Ids are validated (`host__owner__repo`, `[a-z0-9-]+`), so paths cannot escape the data and config folders; files are written atomically; all input is checked against the same schemas as the files.
  - The API only adds repositories on `https://github.com` and `https://gitlab.com`. The token is sent to the project's host, so custom, look-alike or plain-HTTP hosts must be added by hand in `repos.json`, where a human reviews them.
  - Tokens come from the environment, `.env` or the macOS Keychain (ADR-006) and are never returned by the API. One evaluation job runs at a time.
- **Reading from outside stays on the server.** The import of a `package.json` reads the file in the browser and sends only package names, versions and kinds. The server looks up the repositories in the public npm registry, without a token, and adds only repositories on the two public hosts. Private registries are therefore not supported.

## Consequences
- The same files drive both flavors; committing the files changed by the local server publishes them with the next deploy.
- `npm run dev` + `npm run dev:server` (Vite proxies `/api`) give hot reload with write access.
