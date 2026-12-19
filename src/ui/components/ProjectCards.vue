<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * The three overview cards of a set of projects (mock A1): status donut, score by project and most frequent failures.
 * Used by the Projects page and by the page of a tag.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ruleText } from '../i18n';
import { passRate } from '../../core/results';
import type { IndexProject, ProjectSummary, RulesData } from '../../core/results';
import { STATUS_ORDER } from '../../core/status';
import { PRIO_COLORS, STATUS_COLORS } from '../colors';
import { failureCounts } from '../logic';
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
const { t, locale } = useI18n();

const segments = computed(() =>
  STATUS_ORDER.map((s) => ({ key: s, label: t(`status.${s}`), value: props.projects.filter((p) => p.status === s).length, color: STATUS_COLORS[s] })),
);
const passed = computed(() => props.projects.filter((p) => p.status === 'green' || p.status === 'blue').length);
const rateBars = computed<Bar[]>(() =>
  props.projects
    .map((p) => ({ p, rate: passRate(p.counts) }))
    .filter((x) => x.rate !== undefined)
    .sort((a, b) => b.rate! - a.rate!)
    .map(({ p, rate }) => ({ key: p.id, label: p.name, value: rate!, color: STATUS_COLORS[p.status], to: `/project/${p.id}`, display: `${rate}%` })),
);
const failureBars = computed<Bar[]>(() => {
  const ids = new Set(props.projects.map((p) => p.id));
  const latest = props.summaries.filter((s) => ids.has(s.id)).map((s) => s.runs[0]).filter((h): h is NonNullable<typeof h> => h !== undefined);
  return [...failureCounts(latest)]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([id, n]) => ({ key: id, label: ruleText(id, locale.value, props.rules?.rules[id] ?? { title: id, description: '' }).title, value: n, color: PRIO_COLORS[props.rules?.rules[id]?.prio ?? 1], to: `/check/${id}` }));
});
</script>

<template>
  <div class="grid g3">
    <section class="card">
      <div class="card-h"><h3>{{ t('projects.statusCard') }}</h3><p>{{ t('projects.statusSub') }}</p></div>
      <div class="card-b"><DonutChart :segments="segments" :center="`${passed}/${projects.length}`" :label="t('projects.passedOf', { passed, total: projects.length })" /></div>
    </section>
    <section class="card">
      <div class="card-h"><h3>{{ t('projects.scoreCard') }}</h3><p>{{ t('projects.scoreSub') }}</p></div>
      <div class="card-b"><HBars :items="rateBars" :max="100" /></div>
    </section>
    <section class="card">
      <div class="card-h"><h3>{{ t('projects.failuresCard') }}</h3><p>{{ t('projects.failuresSub') }}</p></div>
      <div class="card-b"><HBars :items="failureBars" :max="Math.max(1, ...failureBars.map((b) => b.value))" /></div>
    </section>
  </div>
</template>
