<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { PROJECT_TYPES } from '../../core/projectTypes';
import { reasonText, ruleText } from '../i18n';
import type { RuleReason } from '../../core/types';
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents-icons/dist/navigation-left-arrow.js';
import '@ui5/webcomponents-icons/dist/navigation-right-arrow.js';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import type { ProjectSummary, RulesData } from '../../core/results';
import { loadAllProjects, loadIndex, loadRules, loadRun } from '../data';
import { formatDate } from '../format';
import { compareRuleIds } from '../logic';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import PrioTag from '../components/PrioTag.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const props = defineProps<{ id: string }>();
const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const rules = ref<RulesData>();
const projects = ref<ProjectSummary[]>([]);
/** All check results of the newest run per project id; the shown check can change without loading the page again. */
const latest = ref<Record<string, { id: string; result: boolean; error?: string; reason?: RuleReason }[]>>({});
onMounted(async () => {
  rules.value = await loadRules();
  projects.value = await loadAllProjects(await loadIndex());
  const entries = await Promise.all(projects.value.filter((p) => p.runs[0]).map(async (p) => [p.id, (await loadRun(p.id, p.runs[0]!.id).catch(() => undefined))?.results ?? []] as const));
  latest.value = Object.fromEntries(entries);
});

const rule = computed(() => rules.value?.rules[props.id]);
const text = computed(() => ruleText(props.id, locale.value, rule.value ?? { title: props.id, description: '' }));
const ids = computed(() => Object.keys(rules.value?.rules ?? {}).sort(compareRuleIds));
const neighbour = (d: number): string | undefined => ids.value[ids.value.indexOf(props.id) + d];
const results = computed(() => projects.value.flatMap((p) => (latest.value[p.id] ?? []).filter((x) => x.id === props.id).map((result) => ({ project: p, result }))));
</script>

<template>
  <EmptyState v-if="rules && !rule" :title="t('rules.notFound')" />
  <template v-else-if="rule">
    <PageHeader :title="text.title" :subtitle="text.description" :crumbs="[{ text: t('rules.breadcrumb'), to: '/test-suite' }]">
      <template #tags><span class="muted mono rid">{{ id }}</span><PrioTag :prio="rule.prio" /></template>
      <template #actions>
        <ui5-button icon="navigation-left-arrow" :disabled="!neighbour(-1)" @click="router.push(`/check/${neighbour(-1)}`)">{{ t('rules.previousRule') }}</ui5-button>
        <ui5-button icon="navigation-right-arrow" icon-end :disabled="!neighbour(1)" @click="router.push(`/check/${neighbour(1)}`)">{{ t('rules.nextRule') }}</ui5-button>
      </template>
      <template #facts>
        <div><div class="l">{{ t('rules.colEnabled') }}</div><div class="v-big">{{ rule.enabled ? t('common.on') : t('common.off') }}</div></div>
        <div><div class="l">{{ t('rules.colPlatforms') }}</div><div class="v-big">{{ (rule.platforms ?? ['github', 'gitlab']).map((p) => t(`common.${p}`)).join(', ') }}</div></div>
        <div><div class="l">{{ t('projectType.labelPlural') }}</div><div class="v-big">{{ (rule.projectTypes ?? PROJECT_TYPES).map((p) => t(`projectType.${p}`)).join(', ') }}</div></div>
      </template>
    </PageHeader>
    <main class="content gutter">
      <div class="grid g2 top">
        <section class="grp">
          <h3>{{ t('rules.whatChecked') }}</h3>
          <div class="grp-b"><p class="para">{{ text.description }}</p></div>
        </section>
        <section class="grp">
          <h3>{{ t('rules.effectTitle') }}</h3>
          <div class="grp-b"><p class="para"><strong>{{ t(`prio.${rule.prio}`) }}.</strong> {{ t(`rules.effect.${rule.prio}`) }}</p></div>
        </section>
      </div>
      <section class="grp">
        <h3>{{ t('rules.configuration') }}</h3>
        <div class="grp-b">
          <dl v-if="Object.keys(rule.config).length" class="cfg">
            <template v-for="(v, k) in rule.config" :key="k"><dt class="muted">{{ k }}</dt><dd class="mono">{{ Array.isArray(v) ? v.join(', ') : String(v) }}</dd></template>
          </dl>
          <p v-else class="muted">{{ t('rules.noConfig') }}</p>
        </div>
      </section>
      <section class="tbl-wrap">
        <div class="toolbar"><h3>{{ t('rules.latestResults', { n: results.length }) }}</h3></div>
        <ui5-table @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell>{{ t('projects.colProject') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('run.colResult') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('rules.colRunDate') }}</ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="r in results" :key="r.project.id" interactive :data-to="`/project/${r.project.id}`">
            <ui5-table-cell><router-link :to="`/project/${r.project.id}`" @click.stop><strong>{{ r.project.name }}</strong></router-link></ui5-table-cell>
            <ui5-table-cell>{{ r.result.result ? t('common.passed') : r.result.error ? t('common.notDetermined') : t('common.failed') }}<span v-if="r.result.error" class="cell2"> · {{ r.result.error }}</span><span v-else-if="r.result.reason" class="cell2"> · {{ reasonText(r.result.reason) }}</span></ui5-table-cell>
            <ui5-table-cell><router-link :to="`/project/${r.project.id}/run/${r.project.runs[0]!.id}`" @click.stop>{{ formatDate(r.project.runs[0]!.at, locale, true) }}</router-link></ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>
    </main>
  </template>
  <ui5-busy-indicator v-else active size="L" />
</template>

<style scoped>
.para { margin: 0; }
.rid { font-size: 1rem; }
.top { align-items: start; }
.cfg { display: grid; grid-template-columns: max-content 1fr; gap: .375rem 1.5rem; margin: 0; }
.cfg dd { margin: 0; }
</style>
