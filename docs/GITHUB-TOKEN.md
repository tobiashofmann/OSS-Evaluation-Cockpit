# Setting up Octokit and the GitHub token

This guide is for people who run or maintain the evaluation. It explains how the tool talks to GitHub, which token to
create, and how to provide it on your machine and in GitHub Actions.

## How the tool uses Octokit

All GitHub data is read with [Octokit](https://github.com/octokit) (`@octokit/core` with the throttling and
pagination plugins). The code is in `src/providers/octokit.ts`; the GitHub provider (`src/providers/github.ts`) is the only user.

- **REST** for repository data (branches, releases, files, community profile, Actions, Dependabot, and so on).
- **GraphQL** for Projects v2 boards, maintainer activity and issue response times (rules 23, 29, 32).
- **Throttling:** when GitHub reports a rate limit, Octokit waits and retries (up to 3 times, at most 60 seconds per wait). The Search API is spaced by 2 seconds, so rules 26 and 37 are slower than the others.
- **Pagination:** list endpoints are followed to the last page.
- **Authentication:** the token is passed once, as `auth`, when the client is created. It is never written to logs, to `data/` or to the web app. The browser never sees a token; only the CI job or your local shell does.

You do not have to configure Octokit yourself. You only have to provide a token in the environment variable `token`.

## Why you need a token

| Without token | With token |
| --- | --- |
| 60 requests per hour, shared per IP address | 5,000 requests per hour per user (1,000 for the automatic `GITHUB_TOKEN`) |
| Public data only | Also private repositories you can read |
| Rules 22, 23, 27 (alerts), 14 hardening and 39 (code scanning) cannot return a result | These rules work for repositories where the token has the needed rights |

One evaluation of a repository with all rules needs about 55 requests: 45 REST, 6 Search and 5 GraphQL requests, each with
their own limit. Repositories with very long lists need a few more. So even two
repositories exceed 60 REST requests per hour. The tool therefore stops at start-up if a platform used in `config/repos.json` has no token.

## Which token to create

| Situation | Recommended token |
| --- | --- |
| Evaluating public repositories of other people or organizations, no special rules | **Fine-grained token** with "Public repositories (read-only)" access, or a **classic token without any scope** |
| Evaluating repositories you or your organization own, including the rules that need admin rights | **Fine-grained token** for your user or organization with the permissions below |
| Rule 23 (Projects v2 boards) or private organization data that fine-grained tokens do not cover | **Classic token** with the scopes below |

Use the smallest set of permissions you need and set an expiry date (90 days is a good default).

### Fine-grained token (recommended)

1. GitHub, top right: your avatar, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token**.
2. **Token name:** for example `oss-evaluation-cockpit`. **Expiration:** 90 days. **Resource owner:** your user or the organization that owns the repositories (an organization may require approval of the token).
3. **Repository access:** "Public repositories (read-only)", or "Only select repositories" and pick the ones from `config/repos.json`.
4. **Permissions**, all **Read-only**:

   | Permission | Needed for |
   | --- | --- |
   | Metadata | always (selected automatically) |
   | Contents | files, README, branches, commits (rules 1, 2, 11, 14, 18, 25, 34, 35, 38, 39) |
   | Issues | issue counts, response time (rules 3, 26, 32, 37) |
   | Pull requests | rules 21 and 29 |
   | Actions | CI workflows and runs (rule 20) |
   | Commit statuses, Checks | PR checks (rule 21) |
   | Pages | website check via GitHub Pages (rule 19) |
   | Administration | branch protection details and security settings (rules 14 hardening, 22); only for repositories you administer |
   | Dependabot alerts | rules 27, 28 (source `alerts`) |
   | Code scanning alerts | rule 39 (`codeScanning`) |
   | Organization permission "Projects" (read) | rule 23 (Projects v2 boards) |

5. **Generate token** and copy it right away. GitHub shows it only once.

### Classic token

1. **Settings**, **Developer settings**, **Personal access tokens**, **Tokens (classic)**, **Generate new token (classic)**.
2. Note: `oss-evaluation-cockpit`, expiration 90 days.
3. Scopes: **`public_repo`** (read public repositories; use **`repo`** if private repositories are evaluated), **`read:project`** (rule 23), **`security_events`** (rule 39 on private repositories; public ones work with `public_repo`).
4. Generate and copy the token.
5. If an organization uses SAML single sign-on, open the token in the list and choose **Configure SSO**, **Authorize**.

## Provide the token locally

The tool reads the environment variable **`token`** (GitLab: `gitlab_token`, see the end of this page). On a Mac you can use the Keychain instead of a file, see the next section.

**Option 1: `.env` file (recommended).** `npm run evaluate` loads a file named `.env` in the project folder.

```bash
cp .env.example .env
# open .env and paste the token after "token="
```

`.env` is listed in `.gitignore`, so it is never committed. Do not rename it to a name that is not ignored.

**Option 2: environment variable of your shell.**

```bash
# macOS / Linux, current terminal only
export token=ghp_yourTokenHere
npm run evaluate

# Windows PowerShell
$env:token = "github_pat_yourTokenHere"
npm run evaluate
```

Then run:

```bash
npm run evaluate          # writes data/index.json, data/rules.json and data/projects/*.json
npm run dev               # look at the result in the app
```

**Check that the token works** before a long run:

```bash
curl -s -H "Authorization: Bearer $token" https://api.github.com/rate_limit | head -n 12
# "limit": 5000 means the token is accepted ("limit": 60 means it was ignored)
```

## Use the macOS Keychain instead of a `.env` file

On a Mac you can keep the token out of the file system. The Keychain stores it encrypted, and macOS asks before another
program may read it. This works for the GitHub token (`token`) and the GitLab token (`gitlab_token`).

**Store the token** (once):

```bash
npm run token -- set github      # GitLab: npm run token -- set gitlab
```

macOS shows a hidden prompt (`password data for new item:`). Paste the token and press Enter. The token is typed into
the `security` tool directly: it is not part of any command line, not in your shell history and not in a file. Running
the command again replaces the stored token (for example after a rotation).

**Run as usual:**

```bash
npm run evaluate
```

If no `token` environment variable is set, the tool reads the token from the Keychain and prints
`token: from macOS Keychain` (never the token itself). The first time, macOS asks whether `security` may use the
item; choose **Always Allow** to stop the question, or **Allow** to be asked on every run.

**Other commands:**

```bash
npm run token -- status          # shows which tokens are stored (does not read them)
npm run token -- delete github   # removes the token from the Keychain
```

You can also see and remove the items in the **Keychain Access** app: search for `oss-evaluation-cockpit` (items
`oss-evaluation-cockpit-github` and `oss-evaluation-cockpit-gitlab`, kind "application password").

**Order of sources:** an environment variable (also one from `.env`) always wins over the Keychain, so CI and
one-off overrides keep working. The Keychain is only read for platforms that appear in `config/repos.json`.

What this does not cover:

- **GitHub Actions** has no Keychain. Keep using the repository secret `EVAL_GITHUB_TOKEN` (next section).
- During a run the token is held in the memory of the Node process, like any API client does.
- macOS only. On Linux and Windows use the environment variable or `.env`.
- If the Keychain is locked or you deny access, the run stops with a message; unlock it or run `npm run token -- set github` again.

## Provide the token in GitHub Actions

The workflow `.github/workflows/evaluate.yml` already contains the mapping:

```yaml
env:
  token: ${{ secrets.EVAL_GITHUB_TOKEN || secrets.GITHUB_TOKEN }}
```

1. In your repository: **Settings**, **Secrets and variables**, **Actions**, **New repository secret**.
2. **Name:** `EVAL_GITHUB_TOKEN` (exactly). **Secret:** the token you created. **Add secret**.
3. Run the workflow: **Actions**, **Evaluate projects**, **Run workflow**.

Notes:

- **Without `EVAL_GITHUB_TOKEN`** the workflow falls back to the automatic `GITHUB_TOKEN`. That token can read public repositories, but it is limited to 1,000 requests per hour, it cannot see private repositories of other owners, and it has no admin or alert permissions. That is enough for about 20 projects.
- The evaluation job can only read this repository. A separate job without npm code commits the results ([ADR-017](../adr/017-evaluation-without-write-access.md)). So give `EVAL_GITHUB_TOKEN` only read scopes, too.
- To share one token between several repositories, create it as an **organization secret** and grant the repositories access to it.
- **Secrets are not available to pull requests from forks.** The evaluation runs only on `schedule` and `workflow_dispatch`, so this does not affect it.
- GitHub masks secret values in the job log. Still, never print the token yourself (`echo $token`).
- The token is only used inside the CI job. The published site contains the result JSON files and nothing else.

## GitHub Enterprise Server

**A token is only sent to its own host** ([ADR-014](../adr/014-tokens-bound-to-host.md)). `token` goes to `github.com` and
nowhere else. Every other instance needs its own variable and a token created on that instance; the run stops before the
first request if it is missing. The local server only adds repositories on `github.com` and `gitlab.com`; for other
instances add the entry to `config/repos.json` yourself.

Set `baseUrl` (it must start with `https://`) for the repository in `config/repos.json`:

```json
{ "name": "Internal tool", "type": "tooling", "owner": "platform", "repo": "tool", "baseUrl": "https://github.example.com" }
```

Name the variable after the host: write a dot as `_`, a hyphen as `__`, and add a port after `___`.

| `baseUrl` | Variable |
| --- | --- |
| `https://github.example.com` | `token__github_example_com` |
| `https://git-hub.example.com` | `token__git__hub_example_com` |
| `https://github.example.com:8443` | `token__github_example_com___8443` |

Provide it in `.env` or in the environment (the Keychain holds only the two public tokens):

```bash
# .env
token__github_example_com=ghp_tokenOfThatInstance
```

In GitHub Actions, create a secret and map it in `.github/workflows/evaluate.yml` next to `token`:

```yaml
  token__github_example_com: ${{ secrets.EVAL_EXAMPLE_TOKEN }}
```

The tool then calls `https://github.example.com/api/v3` (REST) and `https://github.example.com/api/graphql`. Repositories
from several instances can be evaluated in one run. Requests are only sent to that address: a next-page link or a
redirect of the API to another origin is refused.

## Troubleshooting

| Message or symptom | Cause and fix |
| --- | --- |
| `Missing environment variable "token__..." for the repos on https://...` | That host needs its own token, see GitHub Enterprise Server above. `token` is never sent to it. |
| `Missing environment variable "token" for GitHub repos` | No token found. Check `.env` (the line must start with `token=`), the Keychain (`npm run token -- status`) or the secret name in the workflow. |
| `... rejected the token "token" (HTTP 401)` | The token is wrong, expired or revoked. Create a new one. The run stops before it writes results. |
| `No project could be read.` | Every project failed, for example because of an outage or missing access. The run counts as failed, so the workflow does not publish its results. |
| "Project not found or no access (404)" | The repository name is wrong, or it is private and the token cannot see it. For organization repositories, also check SSO authorization and the fine-grained token's resource owner. |
| A rule shows "Not determinable" with HTTP 403 | The token lacks a permission for that rule (see the permission table), or the repository is not one you administer. Rules 22, 27 and 28 are skipped instead when their prerequisite is missing. |
| Run is slow, log mentions a rate limit | Octokit is waiting for the limit to reset. Use a token, evaluate fewer repositories per run, or disable rules you do not need in `config/config.json`. |
| `GraphQL: ... INSUFFICIENT_SCOPES` | Rule 23 needs `read:project` (classic) or the organization permission "Projects" (fine-grained). |
| Everything worked yesterday, now the token is rejected | The token expired. Set a calendar reminder for the expiry date and rotate it. |

## Security recommendations

- Use the least privilege that gives the rules you want a result. Read-only permissions are enough for everything.
- Set an expiry date and rotate the token regularly. Prefer a dedicated machine user or a GitHub App for team use over a personal token.
- Prefer the macOS Keychain over `.env` on your own Mac: nothing sensitive is left in the project folder.
- Never commit a token. If one leaks, revoke it immediately under **Settings**, **Developer settings**, then create a new one.
- Keep `.env` out of screenshots, chat messages and support tickets.

## GitLab (short)

GitLab does not use Octokit. Create a personal or project access token with the scope `read_api`, and provide it the same way
under the name **`gitlab_token`** (`.env` line `gitlab_token=...`, repository secret `EVAL_GITLAB_TOKEN`). For self-managed instances set `baseUrl` in `config/repos.json` and provide the token under the name `gitlab_token__<host>` (written as described above, for example `gitlab_token__gitlab_example_com`); `gitlab_token` is only sent to `gitlab.com`.
