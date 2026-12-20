<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import type { IndexData, IndexProject, ProjectSummary } from '../../core/results';
import { STATUS_ORDER } from '../../core/status';
import type { Status } from '../../core/status';
import { aggregateStatus, allTags, hasTag } from '../../core/tags';
import { PROJECT_TYPES } from '../../core/projectTypes';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/add.js';
import '@ui5/webcomponents-icons/dist/upload.js';
import '@ui5/webcomponents-icons/dist/task.js';
import '@ui5/webcomponents-icons/dist/play.js';
import '@ui5/webcomponents-icons/dist/show.js';
import '@ui5/webcomponents-icons/dist/hide.js';
import { dataVersion, loadAllProjects, loadIndex, loadRules, loadVariantsData } from '../data';
import { ApiError } from '../api';
import { activeJob, testProjects, toast, useFlavor } from '../state';
import ProjectDialog from '../components/ProjectDialog.vue';
import ImportDialog from '../components/ImportDialog.vue';
import type { RulesData, VariantsData } from '../../core/results';
import { DEFAULT_PROJECT_SORT, filterProjects, nextProjectSort, nextRunApiCost, sortProjects } from '../logic';
import type { ProjectSortKey } from '../logic';
import { formatDate } from '../format';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import ProjectCards from '../components/ProjectCards.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StatusBuffer from '../components/StatusBuffer.vue';
import StatusLegend from '../components/StatusLegend.vue';
import TagLinks from '../components/TagLinks.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const index = ref<IndexData>();
const projects = ref<ProjectSummary[]>([]);
const rules = ref<RulesData>();
const variants = ref<VariantsData>();
const error = ref(false);
const { canWrite } = useFlavor();
const adding = ref(false);
const importing = ref(false);
const query = ref('');
/** Selected in the status donut or the select above the table; empty = all. */
const statuses = ref<Status[]>([]);
const onStatus = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => {
  const value = e.detail.selectedOption.dataset.value;
  if (value !== 'several') statuses.value = value ? [value as Status] : [];
};
const typeFilter = ref('');
const tagFilter = ref('');

async function load(): Promise<void> {
  try {
    error.value = false;
    index.value = await loadIndex();
    [projects.value, rules.value, variants.value] = await Promise.all([loadAllProjects(index.value), loadRules(), loadVariantsData().catch(() => undefined)]);
  } catch {
    error.value = true;
  }
}
onMounted(load);
watch(dataVersion, load);

/** The built-in variant, whose tolerances the legend names. */
const tolerance = computed(() => variants.value?.variants.find((v) => v.builtin));
/** Newest run of each project, for the buffer of its status. */
const latestRuns = computed(() => new Map(projects.value.map((p) => [p.id, p.runs[0]])));
const testAllBusy = computed(() => activeJob.job?.status === 'running');
const showApiCost = ref(false);

/** Estimated API requests of the next test of one project (see {@link nextRunApiCost}). */
const apiCostFor = (p: IndexProject): number | undefined => nextRunApiCost(p, variants.value?.variants, rules.value?.rules);

/** Tests every project listed (see {@link testProjects}). */
async function testAll(): Promise<void> {
  if (testAllBusy.value || !list.value.length) return;
  try {
    const { tested, error } = await testProjects(list.value, variants.value?.variants);
    if (error !== undefined) toast(t('projects.testAllFailed', { error }), 'error');
    else toast(t('projects.testAllDone', { n: tested }));
  } catch (e) {
    toast(e instanceof ApiError ? e.message : String(e), 'error');
  }
}

const list = computed(() => index.value?.projects ?? []);
const tags = computed(() => allTags(list.value));
/** Overall status of the selected tag (ADR-008), shown above the table while the tag filter is set. */
const tagStatus = computed(() => (tagFilter.value ? aggregateStatus(list.value.filter((p) => hasTag(p, tagFilter.value)).map((p) => p.status)) : undefined));
const sort = ref(DEFAULT_PROJECT_SORT);
const rows = computed(() =>
  sortProjects(
    filterProjects(list.value, { query: query.value, statuses: statuses.value, type: typeFilter.value, tag: tagFilter.value }),
    sort.value,
  ),
);
const sortBy = (key: ProjectSortKey): void => { sort.value = nextProjectSort(sort.value, key); };
const ariaSort = (key: ProjectSortKey): 'ascending' | 'descending' | 'none' => (sort.value.key !== key ? 'none' : sort.value.dir === 'asc' ? 'ascending' : 'descending');
const arrow = (key: ProjectSortKey): string => (sort.value.key !== key ? '' : sort.value.dir === 'asc' ? '▲' : '▼');
</script>

<template>
  <PageHeader :title="t('projects.title')" :subtitle="t('projects.subtitle')">
    <template #actions>
      <template v-if="canWrite">
        <ui5-button design="Emphasized" icon="add" @click="adding = true">{{ t('projects.add') }}</ui5-button>
        <ui5-button icon="upload" @click="importing = true">{{ t('importPkg.open') }}</ui5-button>
        <ui5-button icon="task" @click="router.push('/test')">{{ t('projects.test') }}</ui5-button>
      </template>
    </template>
  </PageHeader>
  <ProjectDialog :open="adding" @close="adding = false" />
  <ImportDialog :open="importing" @close="importing = false" />
  <main class="content gutter">
    <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">
      {{ t('app.loadError') }} <a href="#" @click.prevent="load">{{ t('app.retry') }}</a>
    </ui5-message-strip>
    <section v-else-if="index && !list.length" class="card">
      <EmptyState :title="t('projects.empty')" :text="canWrite ? t('projects.emptyWrite') : t('projects.emptyText')">
        <ui5-button v-if="canWrite" design="Emphasized" icon="add" @click="adding = true">{{ t('projects.add') }}</ui5-button>
      </EmptyState>
    </section>
    <template v-else-if="index">
      <StatusLegend v-if="tolerance" :optional="tolerance.optionalTolerance" :informative="tolerance.infoTolerance" :other-variants="variants!.variants.length > 1" />
      <ProjectCards v-model:statuses="statuses" :projects="list" :summaries="projects" :rules="rules" />

      <section class="tbl-wrap">
        <div class="toolbar">
          <h3>{{ t('projects.table', { n: rows.length }) }}</h3>
          <div class="filters">
            <ui5-button v-if="canWrite" icon="play" :disabled="testAllBusy || !list.length" @click="testAll">{{ t('projects.testAll') }}</ui5-button>
            <ui5-button design="Transparent" :icon="showApiCost ? 'hide' : 'show'" :tooltip="showApiCost ? t('apiCost.hide') : t('apiCost.show')" :accessible-name="showApiCost ? t('apiCost.hide') : t('apiCost.show')" @click="showApiCost = !showApiCost" />
            <ui5-input :placeholder="t('common.search')" :accessible-name="t('common.search')" @input="query = ($event.target as HTMLInputElement).value" />
            <ui5-select :accessible-name="t('projectType.label')" @change="typeFilter = ($event.detail.selectedOption as HTMLElement).dataset.value ?? ''">
              <ui5-option data-value="" :selected="typeFilter === ''">{{ t('projectType.allTypes') }}</ui5-option>
              <ui5-option v-for="p in PROJECT_TYPES" :key="p" :data-value="p" :selected="typeFilter === p">{{ t(`projectType.${p}`) }}</ui5-option>
            </ui5-select>
            <ui5-select v-if="tags.length" :accessible-name="t('tags.filter')" @change="tagFilter = ($event.detail.selectedOption as HTMLElement).dataset.value ?? ''">
              <ui5-option data-value="" :selected="tagFilter === ''">{{ t('tags.allTags') }}</ui5-option>
              <ui5-option v-for="tag in tags" :key="tag" :data-value="tag" :selected="tagFilter === tag">{{ tag }}</ui5-option>
            </ui5-select>
            <ui5-select :accessible-name="t('projects.colStatus')" @change="onStatus">
              <ui5-option data-value="" :selected="!statuses.length">{{ t('projects.allStatuses') }}</ui5-option>
              <ui5-option v-if="statuses.length > 1" data-value="several" selected>{{ t('projects.severalStatuses', { n: statuses.length }) }}</ui5-option>
              <ui5-option v-for="s in STATUS_ORDER" :key="s" :data-value="s" :selected="statuses.length === 1 && statuses[0] === s">{{ t(`status.${s}`) }}</ui5-option>
            </ui5-select>
          </div>
        </div>
        <div v-if="tagStatus" class="tagbar">
          <span class="muted">{{ t('tags.overallOf', { tag: tagFilter }) }}</span>
          <StatusBadge :status="tagStatus" />
          <router-link :to="`/tag/${encodeURIComponent(tagFilter)}`">{{ t('tags.open') }}</router-link>
        </div>
        <ui5-table @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell :aria-sort="ariaSort('name')"><button type="button" class="sort" @click="sortBy('name')">{{ t('projects.colProject') }} <span aria-hidden="true">{{ arrow('name') }}</span></button></ui5-table-header-cell>
            <ui5-table-header-cell width="10rem">{{ t('projectType.label') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="15rem" :aria-sort="ariaSort('status')"><button type="button" class="sort" @click="sortBy('status')">{{ t('projects.colStatus') }} <span aria-hidden="true">{{ arrow('status') }}</span></button></ui5-table-header-cell>
            <ui5-table-header-cell width="7rem" :aria-sort="ariaSort('score')"><button type="button" class="sort" @click="sortBy('score')">{{ t('projects.colPassRate') }} <span aria-hidden="true">{{ arrow('score') }}</span></button></ui5-table-header-cell>
            <ui5-table-header-cell :aria-sort="ariaSort('results')"><button type="button" class="sort" @click="sortBy('results')">{{ t('projects.colResults') }} <span aria-hidden="true">{{ arrow('results') }}</span></button></ui5-table-header-cell>
            <ui5-table-header-cell :aria-sort="ariaSort('last')"><button type="button" class="sort" @click="sortBy('last')">{{ t('projects.colLast') }} <span aria-hidden="true">{{ arrow('last') }}</span></button></ui5-table-header-cell>
            <ui5-table-header-cell v-if="canWrite"><span class="sr-only">{{ t('projects.testRow') }}</span></ui5-table-header-cell>
            <ui5-table-header-cell v-if="showApiCost" width="9rem">{{ t('apiCost.column') }}</ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="p in rows" :key="p.id" interactive :data-to="`/project/${p.id}`">
            <ui5-table-cell>
              <div class="stack">
                <router-link :to="`/project/${p.id}`" @click.stop><strong>{{ p.name }}</strong></router-link>
                <span class="cell2">{{ p.host }} · {{ p.owner }}/{{ p.repo }}</span>
                <TagLinks v-if="p.tags?.length" :tags="p.tags" />
              </div>
            </ui5-table-cell>
            <ui5-table-cell>{{ p.type ? t(`projectType.${p.type}`) : '–' }}</ui5-table-cell>
            <ui5-table-cell><div class="stack"><StatusBadge :status="p.status" /><StatusBuffer :run="latestRuns.get(p.id)" /></div></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ p.counts.score === undefined ? '–' : `${p.counts.score}%` }}</span></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ p.counts.passed }} / {{ p.counts.failed }}</span></ui5-table-cell>
            <ui5-table-cell>
              <div v-if="p.at" class="stack">
                <span>{{ formatDate(p.at, locale) }}</span>
                <span class="cell2">{{ p.variantName ?? t('variants.builtin') }}</span>
              </div>
              <span v-else class="muted">{{ t('projects.neverTested') }}</span>
            </ui5-table-cell>
            <ui5-table-cell v-if="canWrite">
              <ui5-button icon="task" design="Default" @click.stop="router.push(`/test/${p.id}`)">{{ t('projects.testRow') }}</ui5-button>
            </ui5-table-cell>
            <ui5-table-cell v-if="showApiCost">
              <span class="num" :title="t('apiCost.hint')">{{ apiCostFor(p) ?? t('apiCost.notApplicable') }}</span>
            </ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>
    </template>
    <ui5-busy-indicator v-else active size="L" />
  </main>
</template>

<style scoped>
.filters { display: flex; gap: .5rem; flex-wrap: wrap; }
.tagbar { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; padding: 0 1rem .75rem; }
.stack { display: flex; flex-direction: column; }
.sort { all: unset; cursor: pointer; font-weight: inherit; display: inline-flex; gap: .25rem; }
.sort:focus-visible { outline: 2px solid var(--sapContent_FocusColor); }
</style>
