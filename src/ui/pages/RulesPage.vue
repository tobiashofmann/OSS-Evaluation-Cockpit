<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { ruleText } from '../i18n';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/SegmentedButton.js';
import '@ui5/webcomponents/dist/SegmentedButtonItem.js';
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/show.js';
import '@ui5/webcomponents-icons/dist/hide.js';
import type { RulesData } from '../../core/results';
import { estimateApiCost, estimateRuleApiCost } from '../../core/apiCost';
import { PROJECT_TYPES } from '../../core/projectTypes';
import { failureCounts, compareRuleIds, searchRules } from '../logic';
import { loadAllProjects, loadIndex, loadRules } from '../data';
import PageHeader from '../components/PageHeader.vue';
import PrioTag from '../components/PrioTag.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const { t, locale } = useI18n();
const openRow = useRowNavigation();
const rules = ref<RulesData>();
const failing = ref(new Map<string, number>());
const prioFilter = ref('');
const query = ref('');
const error = ref(false);
const showApiCost = ref(false);

onMounted(async () => {
  try {
    rules.value = await loadRules();
    const projects = await loadAllProjects(await loadIndex());
    failing.value = failureCounts(projects.flatMap((p) => (p.runs[0] ? [p.runs[0]] : [])));
  } catch {
    error.value = true;
  }
});

const perType = computed(() =>
  ([1, 2, 3] as const).map((prio) => ({
    prio,
    n: Object.values(rules.value?.rules ?? {}).filter((r) => r.prio === prio && r.enabled).length,
  })),
);
const onFilter = (e: CustomEvent<{ selectedItems: HTMLElement[] }>): void => {
  prioFilter.value = e.detail.selectedItems[0]?.dataset.value ?? '';
};
const summary = (config: Record<string, unknown>): string =>
  Object.entries(config).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`).join(' · ');

/** All checks with the texts shown in their row, which the search looks at. */
const entries = computed(() =>
  Object.entries(rules.value?.rules ?? {})
    .map(([id, r]) => {
      const text = ruleText(id, locale.value, r);
      return { id, r, text, texts: [text.title, text.description, summary(r.config)] };
    })
    .sort((a, b) => compareRuleIds(a.id, b.id)),
);
const rows = computed(() => searchRules(entries.value, query.value).filter(({ r }) => prioFilter.value === '' || String(r.prio) === prioFilter.value));

// The Test Suite is not tied to one project, so the estimate assumes GitHub (the only platform this is modeled for).
const apiCost = computed(() => estimateApiCost(rules.value?.rules ?? {}, 'github'));
const ruleApiCost = (id: string, config: Record<string, unknown>): number | undefined => estimateRuleApiCost(id, config)?.requests;
</script>

<template>
  <PageHeader :title="t('rules.title')" :subtitle="t('rules.subtitle')" />
  <main class="content gutter">
    <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ t('app.loadError') }}</ui5-message-strip>
    <div v-else-if="rules" class="kpis">
      <div v-for="k in perType" :key="k.prio" class="kpi">
        <div class="t">{{ t(`prio.${k.prio}`) }}</div>
        <div class="cell2">{{ t(`rules.effect.${k.prio}`) }}</div>
        <div class="v num">{{ k.n }}</div>
      </div>
    </div>
    <section v-if="rules && !error" class="tbl-wrap">
      <div class="toolbar">
        <h3>{{ t('rules.table', { n: rows.length }) }}</h3>
        <div class="tools">
          <span v-if="showApiCost && apiCost" class="cell2" :title="t('apiCost.hint')">{{ t('apiCost.total', { n: apiCost.total }) }}</span>
          <ui5-button design="Transparent" :icon="showApiCost ? 'hide' : 'show'" :tooltip="showApiCost ? t('apiCost.hide') : t('apiCost.show')" :accessible-name="showApiCost ? t('apiCost.hide') : t('apiCost.show')" @click="showApiCost = !showApiCost" />
          <ui5-input class="search" show-clear-icon :value="query" :placeholder="t('rules.searchHint')" :accessible-name="t('rules.search')" @input="query = ($event.target as HTMLInputElement).value" />
          <ui5-segmented-button :accessible-name="t('rules.colPrio')" @selection-change="onFilter">
            <ui5-segmented-button-item data-value="" :selected="prioFilter === ''">{{ t('common.all') }}</ui5-segmented-button-item>
            <ui5-segmented-button-item v-for="p in [1, 2, 3, 0]" :key="p" :data-value="String(p)" :selected="prioFilter === String(p)">{{ t(`prio.${p}`) }}</ui5-segmented-button-item>
          </ui5-segmented-button>
        </div>
      </div>
      <ui5-table :no-data-text="t('rules.noMatch')" @row-click="openRow">
        <ui5-table-header-row slot="headerRow">
          <ui5-table-header-cell>{{ t('rules.colRule') }}</ui5-table-header-cell>
          <ui5-table-header-cell>{{ t('rules.colPrio') }}</ui5-table-header-cell>
          <ui5-table-header-cell>{{ t('rules.colPlatforms') }}</ui5-table-header-cell>
          <ui5-table-header-cell>{{ t('projectType.labelPlural') }}</ui5-table-header-cell>
          <ui5-table-header-cell>{{ t('rules.colConfig') }}</ui5-table-header-cell>
          <ui5-table-header-cell>{{ t('rules.colFailing') }}</ui5-table-header-cell>
          <ui5-table-header-cell v-if="showApiCost" width="9rem">{{ t('apiCost.column') }}</ui5-table-header-cell>
        </ui5-table-header-row>
        <ui5-table-row v-for="{ id, r, text } in rows" :key="id" interactive :class="{ off: !r.enabled }" :data-to="`/check/${id}`">
          <ui5-table-cell>
            <div class="stack">
              <router-link :to="`/check/${id}`" @click.stop><strong>{{ text.title }}</strong></router-link>
              <span class="cell2">{{ id }} · {{ text.description }}</span>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><PrioTag :prio="r.prio" /></ui5-table-cell>
          <ui5-table-cell>{{ (r.platforms ?? ['github', 'gitlab']).map((p) => t(`common.${p}`)).join(', ') }}</ui5-table-cell>
          <ui5-table-cell>{{ (r.projectTypes ?? PROJECT_TYPES).map((p) => t(`projectType.${p}`)).join(', ') }}</ui5-table-cell>
          <ui5-table-cell><span class="cell2 mono">{{ summary(r.config) || t('rules.noConfig') }}</span></ui5-table-cell>
          <ui5-table-cell><span class="num">{{ failing.get(id) ?? 0 }}</span></ui5-table-cell>
          <ui5-table-cell v-if="showApiCost"><span class="num">{{ ruleApiCost(id, r.config) ?? '–' }}</span></ui5-table-cell>
        </ui5-table-row>
      </ui5-table>
    </section>
    <ui5-busy-indicator v-if="!rules && !error" active size="L" />
  </main>
</template>

<style scoped>
.off { opacity: .55; }
.stack { display: flex; flex-direction: column; }
.search { width: 18rem; max-width: 100%; }
.tools { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
</style>
