---
layout: home

hero:
  name: OSS Evaluation Cockpit
  text: Know the open source you depend on
  tagline: Checks projects on GitHub and GitLab against your own rules and shows at a glance which ones need attention.
  actions:
    - theme: brand
      text: Open the app
      link: /app/
      target: _self
    - theme: alt
      text: Quickstart
      link: /quickstart
    - theme: alt
      text: Quality reports
      link: /quality-reports

features:
  - title: 49 built-in rules
    details: License, security policy, active maintainers, releases, CI, known vulnerabilities and more. Each rule has a priority and thresholds that you can change.
  - title: One status per project
    details: The worst failed check decides between red, yellow, blue and green. Tags show the status of all projects of a product or department.
  - title: Your own standards
    details: Variants change rules and tolerances for selected projects. Your own rules are added as JavaScript modules.
  - title: No database
    details: Configuration and results are files in Git. A weekly GitHub workflow runs the rules and publishes the results.
---

## How it works

1. You list the projects in `config/repos.json`, or import the dependencies of a `package.json` with the local server.
2. `npm run evaluate` runs the rules, on your machine or every week in GitHub Actions.
3. The app shows the results, the history of every project and the reason for its status.

The published app is read-only. To add projects, start tests or edit variants, run the [local server](/quickstart).

How the cockpit itself is tested and what it is made of is shown in the [quality reports](/quality-reports).
