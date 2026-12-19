# ADR-006: Optional macOS Keychain for tokens

- Status: accepted
- Date: 2026-11-04

## Context
Local runs read tokens from environment variables, usually through a plaintext `.env` file. Developers asked for a way to keep tokens out of the file system.

## Decision
- `src/cli/keychain.ts` reads, stores and deletes tokens with the system tool `/usr/bin/security`, called with `execFile` (no shell). No native module and no new dependency.
- **Precedence:** an environment variable (CI, `.env`, explicit override) wins; the Keychain is read only for tokens that are not set and only for platforms used in `repos.json`.
- **The secret never appears on a command line:** `npm run token -- set` runs `add-generic-password ... -w` without a value, so `security` prompts on the terminal. Reads return the secret only on the stdout pipe of the child process. Logs name the source, never the value.
- Items: service `oss-evaluation-cockpit-github` / `oss-evaluation-cockpit-gitlab`, account = current user.
- macOS only. Elsewhere the Keychain is skipped and the existing "missing token" error (with a hint) applies. GitHub Actions keeps using repository secrets.

## Consequences
- No plaintext token in the project folder on a Mac; macOS asks for permission on first use.
- Other platforms' stores (`secret-tool` on Linux, Windows Credential Manager) can be added behind the same `Run` abstraction later.
