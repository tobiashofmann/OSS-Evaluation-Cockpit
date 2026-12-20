// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import '@ui5/webcomponents/dist/Assets.js';
import '@ui5/webcomponents-fiori/dist/Assets.js';
import './styles.css';
import { i18n, initLocale } from './i18n';
import { applyTheme, storedTheme } from './theme';

// The UI5 language and theme must be set before the first UI5 component is defined (components are loaded below),
// otherwise they miss their texts for non-English languages and fail to render.
await initLocale();
applyTheme(storedTheme(), false);

const [{ createApp }, { default: App }, { router }, { toast }, { setErrorTranslation }] = await Promise.all([
  import('vue'),
  import('./App.vue'),
  import('./router'),
  import('./state'),
  import('./api'),
]);
// The server answers in English; these errors are common enough (a change during a run, a mistyped tag) to show them translated.
setErrorTranslation((code) => ({ busy: i18n.global.t('app.busy'), 'job-not-found': i18n.global.t('app.jobLost'), 'invalid-tags': i18n.global.t('tags.invalidList') } as Record<string, string>)[code]);

const app = createApp(App);
// Errors in event handlers must never be silent: show them and log them.
app.config.errorHandler = (error, _instance, info) => {
  console.error(error, info);
  toast(error instanceof Error ? error.message : String(error), 'error', 6000);
};
app.use(router).use(i18n).mount('#app');
