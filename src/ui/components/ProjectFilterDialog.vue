<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Selects the projects a page shows: a table with a checkbox per project and a search. The selection takes effect
 * with Apply; projects hidden by the search stay selected.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/TableSelectionMulti.js';
import type { IndexProject } from '../../core/results';
import { appliedSelection, filterProjects } from '../logic';
import StatusBadge from './StatusBadge.vue';

const props = defineProps<{
  open: boolean;
  projects: readonly IndexProject[];
  /** Ids of the selected projects; empty = all. */
  selected: readonly string[];
}>();
const emit = defineEmits<{ close: []; apply: [selected: string[]] }>();
const { t } = useI18n();

const query = ref('');
const draft = ref<string[]>([]);
watch(() => props.open, (open) => {
  if (!open) return;
  query.value = '';
  draft.value = [...props.selected];
});
const rows = computed(() => filterProjects(props.projects, { query: query.value, statuses: [], type: '' }).sort((a, b) => a.name.localeCompare(b.name)));
/** The table stores the selected row keys as one text, separated by spaces; project ids contain none. */
const onSelection = (e: Event): void => {
  draft.value = (e.target as HTMLElement & { selected?: string }).selected?.split(' ').filter(Boolean) ?? [];
};
function apply(): void {
  emit('apply', appliedSelection(draft.value, props.projects.map((p) => p.id)));
  emit('close');
}
</script>

<template>
  <ui5-dialog :open="open" :header-text="t('results.selectProjects')" @close="emit('close')">
    <div class="body">
      <ui5-input class="full" :value="query" :placeholder="t('results.searchProjects')" :accessible-name="t('results.searchProjects')" @input="query = ($event.target as HTMLInputElement).value" />
      <div class="scroll">
        <ui5-table :no-data-text="t('common.noData')" overflow-mode="Popin" :accessible-name="t('results.selectProjects')">
          <ui5-table-selection-multi slot="features" :selected="draft.join(' ')" @change="onSelection" />
          <ui5-table-header-row slot="headerRow" sticky>
            <ui5-table-header-cell min-width="12rem" importance="2">{{ t('projects.colProject') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="8rem" importance="1">{{ t('projectType.label') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="14rem">{{ t('projects.colStatus') }}</ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="p in rows" :key="p.id" :row-key="p.id">
            <ui5-table-cell><div class="name"><span>{{ p.name }}</span><span v-if="p.name !== `${p.owner}/${p.repo}`" class="cell2">{{ p.owner }}/{{ p.repo }}</span></div></ui5-table-cell>
            <ui5-table-cell>{{ p.type ? t(`projectType.${p.type}`) : '–' }}</ui5-table-cell>
            <ui5-table-cell><StatusBadge :status="p.status" /></ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </div>
    </div>
    <div slot="footer" class="dfoot">
      <span class="muted">{{ draft.length ? t('results.projectsOf', { n: draft.length, total: projects.length }) : t('results.noneMeansAll') }}</span>
      <span class="spacer" />
      <ui5-button design="Transparent" :disabled="!draft.length" @click="draft = []">{{ t('results.clearSelection') }}</ui5-button>
      <ui5-button design="Emphasized" @click="apply">{{ t('results.apply') }}</ui5-button>
      <ui5-button @click="emit('close')">{{ t('projectDialog.cancel') }}</ui5-button>
    </div>
  </ui5-dialog>
</template>

<style scoped>
.body { display: flex; flex-direction: column; gap: .75rem; width: min(46rem, 82vw); }
.full { width: 100%; }
.scroll { height: min(24rem, 50vh); overflow-y: auto; border: 1px solid var(--sapList_BorderColor); border-radius: .25rem; }
.name { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
</style>
