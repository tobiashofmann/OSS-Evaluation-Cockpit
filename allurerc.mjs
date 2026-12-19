// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from 'allure';

// The trend charts read the history file. deploy.yml downloads it from the published site before it builds the report.
export default defineConfig({
  name: 'OSS Evaluation Cockpit',
  output: 'reports/site/allure',
  historyPath: 'reports/site/allure-history.jsonl',
  historyLimit: 20,
  hideLabels: ['host', 'thread', /^_/],
  plugins: {
    awesome: { options: { reportName: 'OSS Evaluation Cockpit: Tests', reportLanguage: 'en', groupBy: ['parentSuite', 'suite', 'subSuite'] } },
  },
});
