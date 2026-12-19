<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/Icon.js';
import '@ui5/webcomponents-icons/dist/product.js';
import '@ui5/webcomponents-icons/dist/line-chart.js';
import '@ui5/webcomponents-icons/dist/task.js';
import '@ui5/webcomponents-icons/dist/action-settings.js';
import '@ui5/webcomponents-icons/dist/decline.js';
import '@ui5/webcomponents-icons/dist/tag.js';
import { dataVersion, loadIndex } from './data';
import { closeProject, closeTag, openProject, openProjects, openTabs, openTag, projectNames, refreshName } from './openTabs';
import { LOCALES, applyLocale, ruleText } from './i18n';
import type { Locale } from './i18n';
import { activeJob, dismissJob, initFlavor, resumeJob, toasts, useFlavor } from './state';
import { THEMES, applyTheme, storedTheme } from './theme';
import type { ThemePreference } from './theme';

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const { flavor } = useFlavor();
const sample = ref(false);
const themePref = ref<ThemePreference>(storedTheme());
const LANG_NAMES: Record<Locale, string> = { en: 'English', de: 'Deutsch', 'pt-BR': 'Português (Brasil)' };

onMounted(async () => {
  await initFlavor();
  void resumeJob();
  try {
    sample.value = (await loadIndex()).sample === true;
  } catch {
    /* pages show their own load error */
  }
});

const valueOf = (e: CustomEvent<{ selectedOption: HTMLElement }>): string => e.detail.selectedOption.dataset.value ?? '';
function onTheme(e: CustomEvent<{ selectedOption: HTMLElement }>): void {
  themePref.value = valueOf(e) as ThemePreference;
  applyTheme(themePref.value);
}
const onLang = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => void applyLocale(valueOf(e) as Locale);

// Keep the document title and keyboard focus in step with navigation (a11y).
router.afterEach(() => {
  document.title = t('app.title');
  void nextTick(() => document.getElementById('main')?.focus({ preventScroll: true }));
});

const TABS = [
  { to: '/projects', key: 'projects', icon: 'product', match: ['projects', 'test'] },
  { to: '/results', key: 'results', icon: 'line-chart', match: ['results'] },
  { to: '/test-suite', key: 'testSuite', icon: 'task', match: ['testSuite', 'check'] },
  { to: '/variants', key: 'variants', icon: 'action-settings', match: ['variants', 'variant'] },
  { to: '/tags', key: 'tags', icon: 'tag', match: ['tags'] },
] as const;
// Project and run pages belong to their own project tab, so no main tab is highlighted for them.
const activeProject = computed(() => (route.name === 'project' || route.name === 'run' ? String(route.params.id) : undefined));
// A tag page belongs to its own tag tab (ADR-008), like a project page.
const activeTag = computed(() => (route.name === 'tag' ? String(route.params.tag) : undefined));
const section = computed(() => (activeProject.value || activeTag.value ? undefined : (TABS.find((tab) => (tab.match as readonly string[]).includes(String(route.name)))?.to ?? '/projects')));

watch(activeProject, (id) => { if (id) openProject(id); }, { immediate: true });
watch(activeTag, (tag) => { if (tag) openTag(tag); }, { immediate: true });
watch(dataVersion, () => openProjects.value.forEach((id) => void refreshName(id)));
onMounted(() => openProjects.value.forEach((id) => void refreshName(id)));

/** Closes a project tab; closing the one being viewed returns to the project list. */
function closeTab(id: string): void {
  closeProject(id);
  if (activeProject.value === id) void router.push('/projects');
}

/** Closes a tag tab; closing the one being viewed returns to the tags overview. */
function closeTagTab(tag: string): void {
  closeTag(tag);
  if (activeTag.value === tag) void router.push('/tags');
}

const job = computed(() => (activeJob.dismissed ? null : activeJob.job));
const summary = computed(() =>
  (['green', 'blue', 'yellow', 'red', 'none'] as const)
    .filter((s) => job.value?.summary?.[s])
    .map((s) => `${job.value!.summary![s]} ${t(`status.${s}`)}`)
    .join(', '),
);
function showResults(): void {
  dismissJob();
  void router.push('/results');
}
</script>

<template>
  <a class="skip" href="#main" @click.prevent="($event.currentTarget as HTMLElement).blur(); ($event.currentTarget as HTMLElement).ownerDocument.getElementById('main')?.focus()">{{ t('a11y.skip') }}</a>
  <header class="shell">
    <div class="brand">
      <span class="mark" aria-hidden="true"><ui5-icon name="task" /></span>
      <strong>{{ t('app.title') }}</strong>
      <span class="sub">{{ t('app.subtitle') }}</span>
    </div>
    <div class="prefs">
      <span class="flavor">{{ t(flavor === 'server' ? 'app.flavorServer' : 'app.flavorReadonly') }}</span>
      <ui5-select :accessible-name="t('lang.label')" @change="onLang">
        <ui5-option v-for="l in LOCALES" :key="l" :data-value="l" :selected="locale === l">{{ LANG_NAMES[l] }}</ui5-option>
      </ui5-select>
      <ui5-select :accessible-name="t('theme.label')" @change="onTheme">
        <ui5-option v-for="m in THEMES" :key="m" :data-value="m" :selected="themePref === m">{{ t(`theme.${m}`) }}</ui5-option>
      </ui5-select>
    </div>
  </header>
  <nav class="tabs" :aria-label="t('nav.label')">
    <router-link v-for="tab in TABS" :key="tab.to" :to="tab.to" class="tab" :class="{ active: section === tab.to }" :aria-current="section === tab.to ? 'page' : undefined">
      <ui5-icon :name="tab.icon" aria-hidden="true" />{{ t(`nav.${tab.key}`) }}
    </router-link>
    <template v-if="openTabs.length">
      <span class="sep" role="separator" aria-orientation="vertical" />
      <template v-for="{ kind, id } in openTabs" :key="`${kind}:${id}`">
        <span v-if="kind === 'project'" class="tab ptab" :class="{ active: activeProject === id }">
          <router-link :to="`/project/${id}`" class="plink" :aria-current="activeProject === id ? 'page' : undefined">{{ projectNames[id] ?? id }}</router-link>
          <button type="button" class="x" :aria-label="t('nav.closeProject', { name: projectNames[id] ?? id })" :title="t('nav.closeProject', { name: projectNames[id] ?? id })" @click="closeTab(id)">
            <ui5-icon name="decline" aria-hidden="true" />
          </button>
        </span>
        <span v-else class="tab ptab" :class="{ active: activeTag === id }">
          <router-link :to="`/tag/${encodeURIComponent(id)}`" class="plink" :aria-current="activeTag === id ? 'page' : undefined" :aria-label="t('nav.tagTab', { tag: id })">
            <ui5-icon name="tag" aria-hidden="true" />{{ id }}
          </router-link>
          <button type="button" class="x" :aria-label="t('nav.closeTag', { tag: id })" :title="t('nav.closeTag', { tag: id })" @click="closeTagTab(id)">
            <ui5-icon name="decline" aria-hidden="true" />
          </button>
        </span>
      </template>
    </template>
  </nav>

  <ui5-message-strip v-if="job && job.status === 'running'" design="Information" :hide-close-button="true" class="strip">
    <ui5-busy-indicator active size="S" class="spin" />
    {{ t('job.running', { label: job.label, i: job.progress?.index ?? 0, n: job.progress?.total ?? 0, project: job.progress?.project ?? '…' }) }}
    <template v-if="job.progress?.rule">
      <span class="jsep" aria-hidden="true" />
      {{ t('job.rule', { title: ruleText(job.progress.rule.id, locale, { title: job.progress.rule.title, description: '' }).title, done: job.progress.rule.done, total: job.progress.rule.total }) }}
    </template>
  </ui5-message-strip>
  <ui5-message-strip v-else-if="job && job.status === 'done'" design="Positive" class="strip" @close="dismissJob">
    {{ t('job.done', { label: job.label, summary: summary || t('job.noResults') }) }}
    <a href="#" @click.prevent="showResults">{{ t('job.showResults') }}</a>
  </ui5-message-strip>
  <ui5-message-strip v-else-if="job && job.status === 'failed'" design="Negative" class="strip" @close="dismissJob">
    {{ t('job.failed', { error: job.error ?? '' }) }}
  </ui5-message-strip>

  <ui5-message-strip v-if="sample" design="Information" :hide-close-button="true">{{ t('app.sample') }}</ui5-message-strip>
  <div id="main" tabindex="-1">
    <router-view />
  </div>

  <div class="toasts" aria-live="polite">
    <div v-for="x in toasts" :key="x.id" class="toast" :class="x.kind">{{ x.text }}</div>
  </div>
</template>

<style scoped>
.skip { position: absolute; left: -999px; top: 0; background: var(--sapTile_Background); padding: .5rem 1rem; z-index: 10; }
.skip:focus { left: 0; }
.shell { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .625rem max(16px, env(safe-area-inset-left)); background: var(--sapShell_Background); }
.brand { display: flex; align-items: center; gap: .625rem; }
.mark { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: .5rem; background: var(--sapBrandColor); color: #fff; }
.sub { color: var(--sapContent_LabelColor); }
.tabs { display: flex; gap: .25rem; overflow-x: auto; padding-inline: max(16px, env(safe-area-inset-left)); background: var(--sapObjectHeader_Background); box-shadow: var(--sapContent_HeaderShadow); }
.tab { display: inline-flex; align-items: center; gap: .5rem; padding: .75rem 1rem .625rem; color: var(--sapTextColor); font-weight: 600; text-decoration: none; border-bottom: 3px solid transparent; white-space: nowrap; }
.tab:hover { background: var(--sapList_Hover_Background); text-decoration: none; }
.tab.active { color: var(--sapSelectedColor); border-bottom-color: var(--sapSelectedColor); }
.tab ui5-icon { width: 1rem; height: 1rem; }
.sep { align-self: stretch; width: 1px; margin: .5rem 1rem; background: var(--sapList_BorderColor); flex: none; }
.ptab { padding-inline-end: .375rem; gap: .25rem; }
.plink { color: inherit; text-decoration: none; max-width: 16rem; overflow: hidden; text-overflow: ellipsis; }
.plink ui5-icon { margin-inline-end: .375rem; vertical-align: -.125rem; }
.x { display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border: 0; border-radius: .25rem; background: transparent; color: inherit; cursor: pointer; }
.x:hover { background: var(--sapList_Hover_Background); }
.x ui5-icon { width: .75rem; height: .75rem; }
.prefs { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.flavor { border: 1px dashed var(--sapContent_LabelColor); border-radius: 1rem; padding: .125rem .625rem; font-size: .75rem; color: var(--sapContent_LabelColor); }
.strip { display: flex; }
.spin { margin-inline-end: .5rem; }
.jsep { display: inline-block; width: 1px; height: 1em; margin: 0 .75rem; vertical-align: middle; background: currentColor; opacity: .5; }
.toasts { position: fixed; inset-inline: 0; bottom: max(1rem, env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: center; gap: .5rem; pointer-events: none; z-index: 20; }
.toast { background: var(--sapShell_Background); color: var(--sapTextColor); box-shadow: var(--sapContent_Shadow2); border-radius: .5rem; padding: .625rem 1rem; }
.toast.error { border-inline-start: 4px solid var(--st-red); }
#main:focus { outline: none; }
</style>
