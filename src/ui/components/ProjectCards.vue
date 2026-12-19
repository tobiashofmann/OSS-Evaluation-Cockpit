<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * The three overview cards of a set of projects (mock A1): status donut, score by project and most frequent failures.
 * The donut filters by status: it always shows all projects, the other two cards only those of the selected statuses.
 * The score card shows 10 projects at a time; rules that are not scored are left out of the failures.
 * Used by the Projects page and by the page of a tag.
 */
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents-icons/dist/clear-filter.js';
import { ruleText } from '../i18n';
import type { IndexProject, ProjectSummary, RulesData } from '../../core/results';
import { STATUS_ORDER } from '../../core/status';
import type { Status } from '../../core/status';
import { PRIO_COLORS, STATUS_COLORS } from '../colors';
import { failureCounts, SCORE_SELECTIONS, selectScores, toggled } from '../logic';
import type { ScoreSelection } from '../logic';
import DonutChart from './DonutChart.vue';
import HBars from './HBars.vue';
import type { Bar } from './HBars.vue';

const props = defineProps<{
  /** Projects with their latest status (rows of `index.json`). */
  projects: readonly IndexProject[];
  /** Summaries of the same projects, for the failures of their latest run. */
  summaries: readonly ProjectSummary[];
  rules?: RulesData;
}>();
/** Selected statuses, shared with the table of the page; empty = all. */
const statuses = defineModel<Status[]>('statuses', { required: true });
const { t, locale } = useI18n();

const shown = computed(() => props.projects.filter((p) => !statuses.value.length || statuses.value.includes(p.status)));

const segments = computed(() =>
  STATUS_ORDER.map((s) => ({ key: s, label: t(`status.${s}`), value: props.projects.filter((p) => p.status === s).length, color: STATUS_COLORS[s] })),
);
const passed = computed(() => props.projects.filter((p) => p.status === 'green' || p.status === 'blue').length);
const selection = ref<ScoreSelection>(SCORE_SELECTIONS[0]!);
const onSelection = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => {
  selection.value = e.detail.selectedOption.dataset.value as ScoreSelection;
};
const rateBars = computed<Bar[]>(() =>
  selectScores(shown.value, selection.value)
    .map(({ project: p, rate }) => ({ key: p.id, label: p.name, value: rate, color: STATUS_COLORS[p.status], to: `/project/${p.id}`, display: `${rate}%` })),
);
const failureBars = computed<Bar[]>(() => {
  const ids = new Set(shown.value.map((p) => p.id));
  const latest = props.summaries.filter((s) => ids.has(s.id)).map((s) => s.runs[0]).filter((h): h is NonNullable<typeof h> => h !== undefined);
  return [...failureCounts(latest, true)]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([id, n]) => ({ key: id, label: ruleText(id, locale.value, props.rules?.rules[id] ?? { title: id, description: '' }).title, value: n, color: PRIO_COLORS[props.rules?.rules[id]?.prio ?? 1], to: `/check/${id}` }));
});
</script>

<template>
  <div class="grid g3">
    <section class="card">
      <div class="card-h with-control">
        <div><h3>{{ t('projects.statusCard') }}</h3><p>{{ t('projects.statusSub') }}</p></div>
        <ui5-button v-if="statuses.length" design="Transparent" icon="clear-filter" @click="statuses = []">{{ t('projects.resetFilter') }}</ui5-button>
      </div>
      <div class="card-b"><DonutChart :segments="segments" :center="`${passed}/${projects.length}`" :label="t('projects.passedOf', { passed, total: projects.length })" :selected="statuses" @toggle="statuses = toggled(statuses, $event as Status)" /></div>
    </section>
    <section class="card">
      <div class="card-h with-control">
        <div><h3>{{ t('projects.scoreCard') }}</h3><p>{{ t('projects.scoreSub') }}</p></div>
        <ui5-select :accessible-name="t('projects.scoreSelect')" @change="onSelection">
          <ui5-option v-for="s in SCORE_SELECTIONS" :key="s" :data-value="s" :selected="selection === s">{{ t(`projects.scoreBy.${s}`) }}</ui5-option>
        </ui5-select>
      </div>
      <div class="card-b"><HBars :items="rateBars" :max="100" /></div>
    </section>
    <section class="card">
      <div class="card-h"><h3>{{ t('projects.failuresCard') }}</h3><p>{{ t('projects.failuresSub') }}</p></div>
      <div class="card-b"><HBars :items="failureBars" :max="Math.max(1, ...failureBars.map((b) => b.value))" /></div>
    </section>
  </div>
</template>

<style scoped>
.with-control { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: .5rem; }
.with-control ui5-select { width: 9.5rem; min-width: 0; margin: 0; }
</style>
