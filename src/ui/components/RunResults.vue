<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { reasonText, ruleText } from '../i18n';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/Icon.js';
import '@ui5/webcomponents-icons/dist/accept.js';
import '@ui5/webcomponents-icons/dist/decline.js';
import type { RuleInfo } from '../../core/results';
import { appliesToProjectType } from '../../core/projectTypes';
import type { Platform, Prio, ProjectType, RuleResult } from '../../core/types';
import { changeOf, compareRuleIds } from '../logic';
import PrioTag from './PrioTag.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const props = defineProps<{ results: RuleResult[]; previous?: { results: readonly { id: string; result: boolean }[] }; rules?: Record<string, RuleInfo>; platform?: Platform; projectType?: ProjectType }>();
const { t, locale } = useI18n();
const openRow = useRowNavigation();

const groups = computed(() =>
  ([1, 2, 3, 0] as Prio[])
    .map((prio) => ({
      prio,
      rows: props.results
        .filter((r) => r.prio === prio)
        .sort((a, b) => compareRuleIds(a.id, b.id))
        .map((r) => ({ ...r, change: changeOf(r, props.previous) })),
    }))
    .filter((g) => g.rows.length > 0),
);
/** Rules known to the suite that this run did not execute (disabled in the variant), limited to the project's platform and type. */
const notRun = computed(() =>
  Object.entries(props.rules ?? {})
    .filter(([id, r]) => !props.results.some((x) => x.id === id) && (!props.platform || !r.platforms || r.platforms.includes(props.platform)) && appliesToProjectType(r, props.projectType))
    .map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => compareRuleIds(a.id, b.id)),
);
const text = (r: { id: string; title: string; description: string }): { title: string; description: string } => ruleText(r.id, locale.value, r);
const condition = (id: string): string => {
  const cfg = props.rules?.[id]?.config ?? {};
  return Object.entries(cfg).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`).join(' · ') || t('rules.noConfig');
};
const CHANGE_CLASS = { first: 'muted', unchanged: 'muted', nowPassing: 'up', nowFailing: 'down' } as const;
</script>

<template>
  <section class="tbl-wrap">
    <ui5-table @row-click="openRow">
      <ui5-table-header-row slot="headerRow">
        <ui5-table-header-cell>{{ t('run.colResult') }}</ui5-table-header-cell>
        <ui5-table-header-cell>{{ t('run.colRule') }}</ui5-table-header-cell>
        <ui5-table-header-cell width="9rem">{{ t('run.colPrio') }}</ui5-table-header-cell>
        <ui5-table-header-cell v-if="rules">{{ t('run.colCondition') }}</ui5-table-header-cell>
        <ui5-table-header-cell width="11rem">{{ t('run.colChange') }}</ui5-table-header-cell>
      </ui5-table-header-row>
      <template v-for="g in groups" :key="g.prio">
        <ui5-table-row>
          <ui5-table-cell style="grid-column: 1 / -1"><strong>{{ t('run.group', { prio: t(`prio.${g.prio}`), n: g.rows.length }) }}</strong></ui5-table-cell>
        </ui5-table-row>
        <ui5-table-row v-for="r in g.rows" :key="r.id" interactive :data-to="`/check/${r.id}`">
          <ui5-table-cell>
            <span class="res" :class="r.result ? 'ok' : r.error ? 'unk' : 'bad'">
              <ui5-icon :name="r.result ? 'accept' : 'decline'" aria-hidden="true" />
              {{ r.result ? t('common.passed') : r.error ? t('common.notDetermined') : t('common.failed') }}
            </span>
            <div v-if="r.error" class="cell2">{{ r.error }}</div>
            <div v-else-if="r.reason" class="cell2">{{ reasonText(r.reason) }}</div>
          </ui5-table-cell>
          <ui5-table-cell>
            <div class="stack">
              <router-link :to="`/check/${r.id}`" @click.stop><strong>{{ text(r).title }}</strong></router-link>
              <span class="cell2">{{ text(r).description }}</span>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><PrioTag :prio="r.prio" /></ui5-table-cell>
          <ui5-table-cell v-if="rules"><span class="cell2 mono">{{ condition(r.id) }}</span></ui5-table-cell>
          <ui5-table-cell><span :class="CHANGE_CLASS[r.change]">{{ t(`common.${r.change}`) }}</span></ui5-table-cell>
        </ui5-table-row>
      </template>
      <template v-if="notRun.length">
        <ui5-table-row>
          <ui5-table-cell style="grid-column: 1 / -1"><strong>{{ t('run.notInVariant', { n: notRun.length }) }}</strong></ui5-table-cell>
        </ui5-table-row>
        <ui5-table-row v-for="r in notRun" :key="r.id" class="off" interactive :data-to="`/check/${r.id}`">
          <ui5-table-cell><span class="muted">{{ t('run.notRun') }}</span></ui5-table-cell>
          <ui5-table-cell>
            <div class="stack">
              <router-link :to="`/check/${r.id}`" @click.stop><strong>{{ text(r).title }}</strong></router-link>
              <span class="cell2">{{ text(r).description }}</span>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><PrioTag :prio="r.prio" /></ui5-table-cell>
          <ui5-table-cell v-if="rules"><span class="cell2 mono">{{ condition(r.id) }}</span></ui5-table-cell>
          <ui5-table-cell><span class="muted">–</span></ui5-table-cell>
        </ui5-table-row>
      </template>
    </ui5-table>
  </section>
</template>

<style scoped>
.off { opacity: .55; }
.stack { display: flex; flex-direction: column; }
.res { display: inline-flex; align-items: center; gap: .375rem; font-weight: 700; }
.res.ok { color: var(--st-green-text); }
.res.bad { color: var(--st-red-text); }
.res.unk { color: var(--st-yellow-text); }
.up { color: var(--st-green-text); font-weight: 700; }
.down { color: var(--st-red-text); font-weight: 700; }
</style>
