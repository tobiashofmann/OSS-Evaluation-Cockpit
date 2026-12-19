# Quickstart

You need [Node.js](https://nodejs.org/) 24 and a copy of the repository.

## Try it with demo data

```sh
npm ci
npm run sample-data
npm run dev
```

The app runs at <http://localhost:5173>. This needs no token. `sample-data` never overwrites real results.

## Evaluate real projects

1. Create a GitHub token and store it in a file `.env` as `token=…`. The [token guide](/docs/GITHUB-TOKEN) shows which rights it needs. On macOS, `npm run token -- set github` keeps it in the Keychain instead.
2. Build the app and start the local server with one command:

   ```sh
   npm start
   ```

3. Open <http://127.0.0.1:5174>, add a project by its URL or import a `package.json`, and start a test.

To evaluate all projects without the app, use `npm run evaluate`.

## Publish the results

The repository contains the GitHub workflows. They need two settings:

1. Under **Settings → Pages**, select **GitHub Actions** as the source.
2. Add the repository secret `EVAL_GITHUB_TOKEN`, and `EVAL_GITLAB_TOKEN` for projects on GitLab.

Every push to `main` then publishes this website with the app. A weekly run evaluates all projects and publishes the new results.
