<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/CheckBox.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/SegmentedButton.js';
import '@ui5/webcomponents/dist/SegmentedButtonItem.js';
import type { RuleInfo } from '../../core/results';
import type { Prio } from '../../core/types';
import { estimateRuleApiCost } from '../../core/apiCost';
import { ruleText } from '../i18n';
import { appliesToProjectType } from '../../core/projectTypes';
import type { ProjectType } from '../../core/projectTypes';
import { clone, compareRuleIds, stableStringify } from '../logic';
import PrioTag from './PrioTag.vue';

/** Effective settings of one check in an editor. */
export interface CheckSetting {
  enabled: boolean;
  config: Record<string, unknown>;
}
export type CheckSettings = Record<string, CheckSetting>;

const props = defineProps<{
  /** Base rules (titles, types and default thresholds). */
  rules: Record<string, RuleInfo>;
  modelValue: CheckSettings;
  readonly?: boolean;
  /** Adds a column with the estimated GitHub API requests of each check, based on its current (live) settings. */
  showApiCost?: boolean;
  /** Type of the tested project: checks that do not apply to it are marked and not counted. */
  projectType?: ProjectType;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: CheckSettings] }>();
const { t, locale } = useI18n();
const router = useRouter();
const filter = ref<'all' | '1' | '2' | '3'>('all');

const rows = computed(() => Object.keys(props.rules).sort(compareRuleIds).map((id) => ({ id, rule: props.rules[id]!, setting: props.modelValue[id] ?? { enabled: false, config: {} } })));
const types: Prio[] = [1, 2, 3, 0];
const groups = computed(() =>
  types
    .map((prio) => {
      const all = rows.value.filter((r) => r.rule.prio === prio);
      return { prio, all, shown: filter.value === 'all' || filter.value === String(prio) ? all : [] };
    })
    .filter((g) => g.all.length > 0),
);
const applies = (rule: RuleInfo): boolean => appliesToProjectType(rule, props.projectType);
const isSelected = (r: { rule: RuleInfo; setting: CheckSetting }): boolean => r.setting.enabled && applies(r.rule);
const selected = computed(() => rows.value.filter(isSelected).length);
const typeNames = (rule: RuleInfo): string => (rule.projectTypes ?? []).map((p) => t(`projectType.${p}`)).join(', ');

function emitWith(mutate: (draft: CheckSettings) => void): void {
  const draft = clone(props.modelValue);
  mutate(draft);
  emit('update:modelValue', draft);
}
const setEnabled = (id: string, enabled: boolean): void => emitWith((d) => { d[id]!.enabled = enabled; });
const setParam = (id: string, key: string, value: unknown): void => emitWith((d) => { d[id]!.config[key] = value; });
const selectAll = (): void => emitWith((d) => { for (const id of Object.keys(d)) d[id]!.enabled = true; });
const clear = (): void => emitWith((d) => { for (const id of Object.keys(d)) d[id]!.enabled = false; });
const mandatoryOnly = (): void => emitWith((d) => { for (const [id, r] of Object.entries(props.rules)) d[id]!.enabled = r.prio === 1; });
const resetParams = (): void => emitWith((d) => { for (const [id, r] of Object.entries(props.rules)) d[id]!.config = clone(r.config); });

const isAdjusted = (id: string): boolean => stableStringify(props.modelValue[id]?.config) !== stableStringify(props.rules[id]?.config);
const show = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : String(v));
const summary = (config: Record<string, unknown>): string => Object.entries(config).map(([k, v]) => `${k}: ${show(v)}`).join(' · ') || t('rules.noConfig');

function onNumber(id: string, key: string, e: Event): void {
  const n = Number((e.target as HTMLInputElement).value);
  if (!Number.isNaN(n)) setParam(id, key, n);
}
const onText = (id: string, key: string, e: Event): void => setParam(id, key, (e.target as HTMLInputElement).value);
const onList = (id: string, key: string, e: Event): void => setParam(id, key, (e.target as HTMLInputElement).value.split(',').map((x) => x.trim()).filter(Boolean));
const onFilter = (e: CustomEvent<{ selectedItems: HTMLElement[] }>): void => {
  filter.value = (e.detail.selectedItems[0]?.dataset.value ?? 'all') as typeof filter.value;
};
const typeLabel = (p: Prio): string => t(`prio.${p}`);
const text = (id: string): { title: string; description: string } => ruleText(id, locale.value, props.rules[id]!);
const apiCost = (id: string): number | undefined => estimateRuleApiCost(id, props.modelValue[id]?.config ?? props.rules[id]?.config ?? {})?.requests;
</script>

<template>
  <section class="tbl-wrap">
    <div class="toolbar">
      <h3>{{ t('test.checks', { x: selected, n: rows.length }) }}</h3>
      <div class="tools">
        <ui5-segmented-button :accessible-name="t('rules.colPrio')" @selection-change="onFilter">
          <ui5-segmented-button-item data-value="all" :selected="filter === 'all'">{{ t('common.all') }}</ui5-segmented-button-item>
          <ui5-segmented-button-item v-for="p in [1, 2, 3]" :key="p" :data-value="String(p)" :selected="filter === String(p)">{{ typeLabel(p as Prio) }}</ui5-segmented-button-item>
        </ui5-segmented-button>
        <template v-if="!readonly">
          <ui5-button design="Transparent" @click="selectAll">{{ t('test.selectAll') }}</ui5-button>
          <ui5-button design="Transparent" @click="mandatoryOnly">{{ t('test.mandatoryOnly') }}</ui5-button>
          <ui5-button design="Transparent" @click="clear">{{ t('test.clear') }}</ui5-button>
          <ui5-button design="Transparent" @click="resetParams">{{ t('test.resetParams') }}</ui5-button>
        </template>
      </div>
    </div>
    <ui5-table>
      <ui5-table-header-row slot="headerRow">
        <ui5-table-header-cell width="4rem"><span class="sr-only">{{ t('test.selected') }}</span></ui5-table-header-cell>
        <ui5-table-header-cell>{{ t('rules.colRule') }}</ui5-table-header-cell>
        <ui5-table-header-cell width="9rem">{{ t('rules.colPrio') }}</ui5-table-header-cell>
        <ui5-table-header-cell width="22rem">{{ t('test.colParams') }}</ui5-table-header-cell>
        <ui5-table-header-cell width="14rem">{{ t('test.colDefault') }}</ui5-table-header-cell>
        <ui5-table-header-cell v-if="showApiCost" width="9rem">{{ t('apiCost.column') }}</ui5-table-header-cell>
      </ui5-table-header-row>
      <template v-for="g in groups" :key="g.prio">
        <ui5-table-row>
          <ui5-table-cell style="grid-column: 1 / -1"><strong>{{ t('test.groupCount', { type: typeLabel(g.prio), x: g.all.filter(isSelected).length, n: g.all.length }) }}</strong></ui5-table-cell>
        </ui5-table-row>
        <ui5-table-row v-for="r in g.shown" :key="r.id" :class="{ off: !isSelected(r) }">
          <ui5-table-cell>
            <ui5-checkbox :checked="r.setting.enabled" :disabled="readonly" :accessible-name="text(r.id).title" @change="setEnabled(r.id, ($event.target as HTMLInputElement).checked)" />
          </ui5-table-cell>
          <ui5-table-cell>
            <div class="stack">
              <a href="#" @click.prevent="router.push(`/check/${r.id}`)"><strong>{{ text(r.id).title }}</strong></a>
              <span class="cell2">{{ text(r.id).description }}</span>
              <span v-if="r.rule.projectTypes" class="cell2">{{ applies(r.rule) ? t('projectType.only', { types: typeNames(r.rule) }) : t('projectType.notFor', { types: typeNames(r.rule) }) }}</span>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><PrioTag :prio="r.rule.prio" /></ui5-table-cell>
          <ui5-table-cell>
            <div class="params">
              <span v-if="!Object.keys(r.rule.config).length" class="muted">{{ t('rules.noConfig') }}</span>
              <label v-for="(def, key) in r.rule.config" :key="key" class="param">
                <span class="k">{{ key }}</span>
                <ui5-checkbox v-if="typeof def === 'boolean'" :checked="r.setting.config[key] === true" :disabled="readonly || !r.setting.enabled" :accessible-name="String(key)" @change="setParam(r.id, String(key), ($event.target as HTMLInputElement).checked)" />
                <ui5-input v-else-if="typeof def === 'number'" type="Number" class="in-num" :value="String(r.setting.config[key] ?? def)" :disabled="readonly || !r.setting.enabled" :accessible-name="String(key)" @input="onNumber(r.id, String(key), $event)" />
                <ui5-input v-else-if="Array.isArray(def)" class="in-list" :value="show(r.setting.config[key] ?? def)" :disabled="readonly || !r.setting.enabled" :accessible-name="String(key)" @input="onList(r.id, String(key), $event)" />
                <ui5-input v-else-if="typeof def === 'string'" class="in-text" :value="String(r.setting.config[key] ?? def)" :disabled="readonly || !r.setting.enabled" :accessible-name="String(key)" @input="onText(r.id, String(key), $event)" />
                <span v-else class="mono">{{ JSON.stringify(def) }}</span>
              </label>
              <ui5-tag v-if="isAdjusted(r.id)" design="Set" hide-state-icon>{{ t('test.adjusted') }}</ui5-tag>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><span class="cell2 mono">{{ summary(r.rule.config) }}</span></ui5-table-cell>
          <ui5-table-cell v-if="showApiCost"><span class="num" :title="t('apiCost.hint')">{{ apiCost(r.id) ?? '–' }}</span></ui5-table-cell>
        </ui5-table-row>
      </template>
    </ui5-table>
  </section>
</template>

<style scoped>
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem; }
.stack { display: flex; flex-direction: column; }
.off { opacity: .5; }
.params { display: flex; flex-wrap: wrap; gap: .5rem .75rem; align-items: center; }
.param { display: inline-flex; flex-direction: column; gap: .125rem; }
.param .k { font-size: .6875rem; color: var(--sapContent_LabelColor); }
.in-num { width: 6rem; }
.in-text { width: 11rem; }
.in-list { width: 18rem; max-width: 100%; }
</style>
