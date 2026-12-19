<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/SegmentedButton.js';
import '@ui5/webcomponents/dist/SegmentedButtonItem.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents-icons/dist/filter.js';
import '@ui5/webcomponents-icons/dist/clear-filter.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import type { IndexData, IndexProject, ProjectSummary, RulesData, VariantsData } from '../../core/results';
import { STATUS_ORDER } from '../../core/status';
import { PRIO_COLORS, STATUS_COLORS } from '../colors';
import { ADHOC_VARIANT_ID } from '../../core/variants';
import { dataVersion, loadAllProjects, loadIndex, loadRules, loadVariantsData } from '../data';
import { formatDate } from '../format';
import { failedByType, failuresInRuns, filterRuns, flattenRuns, periodRange, runKpis } from '../logic';
import type { Period } from '../logic';
import { ruleText } from '../i18n';
import DonutChart from '../components/DonutChart.vue';
import EmptyState from '../components/EmptyState.vue';
import HBars from '../components/HBars.vue';
import MultiTrend from '../components/MultiTrend.vue';
import PageHeader from '../components/PageHeader.vue';
import ProjectFilterDialog from '../components/ProjectFilterDialog.vue';
import RunTimeline from '../components/RunTimeline.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const { t, locale } = useI18n();
const openRow = useRowNavigation();
const projects = ref<ProjectSummary[]>([]);
const rules = ref<RulesData>();
const variants = ref<VariantsData>();
const loaded = ref(false);
const error = ref(false);

const period = ref<Period>('90d');
const customFrom = ref('');
const customTo = ref('');
const variant = ref('all');
/** Ids of the selected projects; empty = all. */
const selected = ref<string[]>([]);
const selecting = ref(false);
const indexProjects = ref<IndexProject[]>([]);

async function load(): Promise<void> {
  try {
    error.value = false;
    const index: IndexData = await loadIndex();
    [projects.value, rules.value] = await Promise.all([loadAllProjects(index), loadRules()]);
    indexProjects.value = index.projects;
    variants.value = await loadVariantsData().catch(() => undefined);
    loaded.value = true;
  } catch {
    error.value = true;
  }
}
onMounted(load);
watch(dataVersion, load);

const allRuns = computed(() => flattenRuns(projects.value).filter((r) => r.run.status !== 'none' || r.run.counts.passed + r.run.counts.failed > 0));
const range = computed(() => periodRange(period.value, new Date(), { from: customFrom.value, to: customTo.value }));
const runs = computed(() => filterRuns(allRuns.value, { ...range.value, variant: variant.value, projects: selected.value }));

const shownFrom = computed(() => (Number.isFinite(range.value.from) ? range.value.from : Math.min(...allRuns.value.map((r) => r.time), range.value.to)));
const axisFrom = computed(() => (runs.value.length ? Math.min(shownFrom.value, ...runs.value.map((r) => r.time)) : shownFrom.value));
const axisTo = computed(() => Math.max(range.value.to, ...runs.value.map((r) => r.time)));

const tip = (r: (typeof runs.value)[number]): string => `${r.project.name} · ${formatDate(r.run.at, locale.value, true)} · ${t(`status.${r.run.status}`)} · ${r.run.counts.score ?? '–'}%`;
const link = (r: (typeof runs.value)[number]): string => `/project/${r.project.id}/run/${r.run.id}`;

const kpis = computed(() => runKpis(runs.value));
const kpiRange = computed(() => {
  const { first, last } = kpis.value;
  const date = (time: number): string => formatDate(new Date(time).toISOString(), locale.value);
  return first === undefined || last === undefined ? '–' : `${date(first)} – ${date(last)}`;
});

const timelineRows = computed(() =>
  projects.value
    .filter((p) => runs.value.some((r) => r.project.id === p.id))
    .map((p) => ({
      id: p.id, label: p.name,
      runs: runs.value.filter((r) => r.project.id === p.id).map((r) => ({ t: r.time, status: r.run.status, tip: tip(r), to: link(r) })),
    })),
);
const series = computed(() =>
  timelineRows.value.map((row, i) => {
    const p = projects.value.find((x) => x.id === row.id)!;
    return {
      id: row.id, label: row.label, color: `var(--sapChart_OrderedColor_${(i % 12) + 1})`,
      points: runs.value.filter((r) => r.project.id === p.id).flatMap((r) => {
        const value = r.run.counts.score;
        return value === undefined ? [] : [{ t: r.time, value, tip: tip(r), to: link(r) }];
      }),
    };
  }),
);
const segments = computed(() => STATUS_ORDER.map((s) => ({ key: s, label: t(`status.${s}`), value: runs.value.filter((r) => r.run.status === s).length, color: STATUS_COLORS[s] })));
const failureBars = computed(() =>
  failuresInRuns(runs.value).slice(0, 7).map(([id, n]) => ({
    key: id, label: ruleText(id, locale.value, rules.value?.rules[id] ?? { title: id, description: '' }).title, value: n,
    color: PRIO_COLORS[rules.value?.rules[id]?.prio ?? 1], to: `/check/${id}`,
  })),
);
const tableRuns = computed(() => runs.value.slice(0, 200));

const variantOptions = computed(() => [
  { id: 'all', name: t('results.allVariants') },
  ...(variants.value?.variants ?? []).map((v) => ({ id: v.id, name: v.builtin ? t('variants.builtin') : v.name })),
  { id: ADHOC_VARIANT_ID, name: t('results.adhoc') },
]);
const vname = (v?: string): string => v ?? t('variants.builtin');
const onPeriod = (e: CustomEvent<{ selectedItems: HTMLElement[] }>): void => {
  period.value = (e.detail.selectedItems[0]?.dataset.value ?? '90d') as Period;
};
const onVariant = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => {
  variant.value = e.detail.selectedOption.dataset.value ?? 'all';
};
/** Text of the project filter: all, the name of a single project, or the number of projects. */
const projectsLabel = computed(() => {
  const total = indexProjects.value.length;
  if (!selected.value.length) return t('results.allProjects', { n: total });
  const single = selected.value.length === 1 ? indexProjects.value.find((p) => p.id === selected.value[0])?.name : undefined;
  return single ?? t('results.countOf', { n: selected.value.length, total });
});
</script>

<template>
  <PageHeader :title="t('results.title')" :subtitle="t('results.subtitle')">
    <template #facts>
      <div class="filters">
        <div class="frow">
          <span class="l">{{ t('results.period') }}</span>
          <ui5-segmented-button :accessible-name="t('results.period')" @selection-change="onPeriod">
            <ui5-segmented-button-item v-for="p in (['30d', '90d', '12m', 'all', 'custom'] as const)" :key="p" :data-value="p" :selected="period === p">{{ t(`results.p.${p}`) }}</ui5-segmented-button-item>
          </ui5-segmented-button>
          <template v-if="period === 'custom'">
            <label class="date"><span class="l">{{ t('results.from') }}</span><input v-model="customFrom" type="date"></label>
            <label class="date"><span class="l">{{ t('results.to') }}</span><input v-model="customTo" type="date"></label>
          </template>
          <span class="l">{{ t('results.variant') }}</span>
          <ui5-select :accessible-name="t('results.variant')" @change="onVariant">
            <ui5-option v-for="o in variantOptions" :key="o.id" :data-value="o.id" :selected="variant === o.id">{{ o.name }}</ui5-option>
          </ui5-select>
          <div class="together">
            <span class="l">{{ t('results.projects') }}</span>
            <ui5-button icon="filter" :accessible-name="`${t('results.selectProjects')}: ${projectsLabel}`" @click="selecting = true">{{ projectsLabel }}</ui5-button>
            <ui5-button v-if="selected.length" design="Transparent" icon="clear-filter" :tooltip="t('projects.resetFilter')" :accessible-name="t('projects.resetFilter')" @click="selected = []" />
          </div>
        </div>
      </div>
    </template>
  </PageHeader>
  <ProjectFilterDialog :open="selecting" :projects="indexProjects" :selected="selected" @close="selecting = false" @apply="selected = $event" />

  <main class="content gutter">
    <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ t('app.loadError') }} <a href="#" @click.prevent="load">{{ t('app.retry') }}</a></ui5-message-strip>
    <ui5-busy-indicator v-else-if="!loaded" active size="L" />
    <template v-else>
      <div class="kpis">
        <div class="kpi"><div class="t">{{ t('results.kRuns') }}</div><div class="cell2">{{ kpiRange }}</div><div class="v num">{{ kpis.runs }}</div></div>
        <div class="kpi"><div class="t">{{ t('results.kProjects') }}</div><div class="cell2">{{ t('results.inPeriod') }}</div><div class="v num">{{ kpis.projects }}</div></div>
        <div class="kpi"><div class="t">{{ t('results.kPassRate') }}</div><div class="cell2">{{ t('results.passedOrNotes') }}</div><div class="v num">{{ kpis.passRate }}<small> %</small></div></div>
        <div class="kpi"><div class="t">{{ t('results.kAvg') }}</div><div class="cell2">{{ t('results.passedChecks') }}</div><div class="v num">{{ kpis.averageScore }}<small> %</small></div></div>
        <div class="kpi"><div class="t">{{ t('results.kFailed') }}</div><div class="cell2">{{ t('results.mandatoryFailed') }}</div><div class="v num" :class="{ red: kpis.failed > 0 }">{{ kpis.failed }}</div></div>
      </div>

      <section class="card">
        <div class="card-h row">
          <div><h3>{{ t('results.timeline') }}</h3><p>{{ t('results.timelineSub') }}</p></div>
          <ul class="legend">
            <li v-for="s in (['green', 'blue', 'yellow', 'red'] as const)" :key="s"><span class="dot" :style="{ background: STATUS_COLORS[s] }" />{{ t(`status.${s}`) }}</li>
          </ul>
        </div>
        <div class="card-b">
          <RunTimeline v-if="runs.length" :rows="timelineRows" :from="axisFrom" :to="axisTo" />
          <p v-else class="muted">{{ t('results.noRuns') }}</p>
        </div>
      </section>

      <div class="grid g2 top">
        <section class="card">
          <div class="card-h"><h3>{{ t('results.trend') }}</h3><p>{{ t('results.perProject') }}</p></div>
          <div class="card-b">
            <MultiTrend v-if="runs.length" :series="series" :from="axisFrom" :to="axisTo" />
            <p v-else class="muted">{{ t('results.noRuns') }}</p>
          </div>
        </section>
        <div class="stack2">
          <section class="card">
            <div class="card-h"><h3>{{ t('results.statusOfRuns') }}</h3></div>
            <div class="card-b"><DonutChart :segments="segments" :center="String(runs.length)" :label="t('results.statusOfRuns')" /></div>
          </section>
          <section class="card">
            <div class="card-h"><h3>{{ t('results.mostFailed') }}</h3><p>{{ t('results.failuresInPeriod') }}</p></div>
            <div class="card-b"><HBars :items="failureBars" :max="Math.max(1, ...failureBars.map((b) => b.value))" /></div>
          </section>
        </div>
      </div>

      <section class="tbl-wrap">
        <div class="toolbar"><h3>{{ t('results.runsTable', { n: tableRuns.length }) }}</h3></div>
        <EmptyState v-if="!tableRuns.length" :title="t('results.noRunsTitle')" :text="t('results.noRunsText')" />
        <ui5-table v-else @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell>{{ t('project.colDate') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('projects.colProject') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('project.colVariant') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="15rem">{{ t('project.colStatus') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="6rem">{{ t('project.colPassRate') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="9rem">{{ t('project.colFailed') }}</ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="r in tableRuns" :key="r.project.id + r.run.at + (r.run.variantId ?? '')" interactive :data-to="link(r)">
            <ui5-table-cell><router-link :to="link(r)" @click.stop>{{ formatDate(r.run.at, locale, true) }}</router-link></ui5-table-cell>
            <ui5-table-cell>{{ r.project.name }}</ui5-table-cell>
            <ui5-table-cell>{{ vname(r.run.variantName) }}</ui5-table-cell>
            <ui5-table-cell><StatusBadge :status="r.run.status" /></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ r.run.counts.score ?? '–' }}{{ r.run.counts.score === undefined ? '' : '%' }}</span></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ failedByType(r.run).mandatory }} / {{ failedByType(r.run).optional }} / {{ failedByType(r.run).informative }}</span></ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>
    </template>
  </main>
</template>

<style scoped>
.filters { display: flex; flex-direction: column; gap: .75rem; width: 100%; }
.frow { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .75rem; }
.together { display: flex; align-items: center; gap: .5rem; min-width: 0; }
.l { color: var(--sapContent_LabelColor); }
.date { display: inline-flex; align-items: center; gap: .375rem; }
.date input { font: inherit; padding: .375rem .5rem; border: 1px solid var(--sapField_BorderColor); border-radius: .25rem; background: var(--sapField_Background); color: var(--sapTextColor); }
.kpi small { font-size: 1rem; color: var(--sapContent_LabelColor); }
.kpi .red { color: var(--st-red-text); }
.row { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .5rem; align-items: flex-start; }
.legend { margin: 0; }
.top { align-items: start; }
.stack2 { display: flex; flex-direction: column; gap: 1.25rem; }
</style>
