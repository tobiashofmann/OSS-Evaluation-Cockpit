# ADR-014: Tokens are bound to their host

- Status: accepted
- Date: 2026-11-27

## Context
The token of a platform was sent to whatever `baseUrl` a repository in `repos.json` named, also over `http`. A hand-edited or merged file could hand the token, in CI the repository secret, to a foreign host. The local server refuses custom hosts, the command line did not.

## Decision
- `baseUrl` must start with `https://`.
- `token` is sent only to github.com, `gitlab_token` only to gitlab.com. Every other host needs its own environment variable: `token__<host>` (GitHub) or `gitlab_token__<host>` (GitLab).
- In `<host>` a dot is written `_`, a hyphen `__`, and a port follows `___`. A simpler replacement would give `github.example.com` and the foreign domain `github-example.com` the same variable. Hosts that cannot be written this way (IP v6, underscores) are refused.
- There is no fallback. A missing variable stops the run before the first request.
- Both API clients send requests only to the origin of the API, so next-page links cannot move a token elsewhere. The GitLab client follows redirects itself and only within that origin, because `fetch` forwards its `private-token` header to other origins.
- Tokens of custom hosts come from the environment or `.env`; the macOS Keychain holds only the two public tokens.

## Consequences
- Existing setups with a custom host must provide the new variable (no repository of the standard configuration uses one).
- One run can evaluate several instances.
- Anyone who can change `repos.json` can still name a host, but only a host whose token was deliberately provided receives one.
- In GitHub Actions the secret of a custom host must be mapped to its variable in the workflow.
- A host that redirects API calls to another origin no longer works.
