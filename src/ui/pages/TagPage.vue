<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Page of one tag (ADR-008): the overall status of its projects, the overview cards of the Projects page for just these
 * projects, and the project table. With the local server projects can be added and removed, or the tag deleted.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/add.js';
import '@ui5/webcomponents-icons/dist/play.js';
import '@ui5/webcomponents-icons/dist/delete.js';
import '@ui5/webcomponents-icons/dist/decline.js';
import type { IndexData, ProjectSummary, RulesData, VariantsData } from '../../core/results';
import { aggregateStatus, countStatuses, hasTag } from '../../core/tags';
import { ApiError, api } from '../api';
import { dataVersion, invalidateData, loadAllProjects, loadIndex, loadRules, loadVariantsData } from '../data';
import { formatDate } from '../format';
import type { Status } from '../../core/status';
import { DEFAULT_PROJECT_SORT, filterProjects, sortProjects } from '../logic';
import { closeTag } from '../openTabs';
import { activeJob, testProjects, toast, useFlavor } from '../state';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import ProjectCards from '../components/ProjectCards.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StatusBuffer from '../components/StatusBuffer.vue';
import StatusMix from '../components/StatusMix.vue';
import TagProjectsDialog from '../components/TagProjectsDialog.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const props = defineProps<{ tag: string }>();
const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const { canWrite } = useFlavor();
const index = ref<IndexData>();
const summaries = ref<ProjectSummary[]>([]);
const rules = ref<RulesData>();
const variants = ref<VariantsData>();
const error = ref(false);
const adding = ref(false);
const deleting = ref(false);

async function load(): Promise<void> {
  try {
    error.value = false;
    index.value = await loadIndex();
    [summaries.value, rules.value, variants.value] = await Promise.all([loadAllProjects(index.value), loadRules().catch(() => undefined), loadVariantsData().catch(() => undefined)]);
  } catch {
    error.value = true;
  }
}
watch(() => props.tag, load, { immediate: true });
watch(dataVersion, load);

const all = computed(() => index.value?.projects ?? []);
const members = computed(() => all.value.filter((p) => hasTag(p, props.tag)));
/** Selected in the status donut; empty = all. */
const statuses = ref<Status[]>([]);
watch(() => props.tag, () => { statuses.value = []; });
const rows = computed(() => sortProjects(filterProjects(members.value, { query: '', statuses: statuses.value, type: '' }), DEFAULT_PROJECT_SORT));
const latestRuns = computed(() => new Map(summaries.value.map((p) => [p.id, p.runs[0]])));
const counts = computed(() => countStatuses(members.value.map((p) => p.status)));
const status = computed(() => aggregateStatus(members.value.map((p) => p.status)));
const lastTest = computed(() => members.value.map((p) => p.at).filter(Boolean).sort().at(-1));
const busy = computed(() => activeJob.job?.status === 'running');

/** Tests all projects of the tag, each with the variant of its latest run. */
async function testAll(): Promise<void> {
  if (busy.value || !members.value.length) return;
  try {
    const { tested, error: failure } = await testProjects(members.value, variants.value?.variants);
    if (failure !== undefined) toast(t('projects.testAllFailed', { error: failure }), 'error');
    else toast(t('projects.testAllDone', { n: tested }));
  } catch (e) {
    toast(e instanceof ApiError ? e.message : String(e), 'error');
  }
}

/** Removes the tag from one project. */
async function untag(projectId: string, name: string): Promise<void> {
  try {
    await api.untagProject(props.tag, projectId);
    toast(t('tags.removedOne', { name, tag: props.tag }));
    invalidateData();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}

/** Removes the tag from all projects; the tag is gone afterwards. */
async function removeTag(): Promise<void> {
  try {
    await api.deleteTag(props.tag);
    deleting.value = false;
    closeTag(props.tag);
    invalidateData();
    toast(t('tags.deleted', { tag: props.tag }));
    void router.push('/tags');
  } catch (e) {
    deleting.value = false;
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
</script>

<template>
  <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">
    {{ t('app.loadError') }} <a href="#" @click.prevent="load">{{ t('app.retry') }}</a>
  </ui5-message-strip>
  <template v-else-if="index && !members.length">
    <PageHeader :title="tag" :crumbs="[{ text: t('tags.breadcrumb'), to: '/tags' }]" />
    <main class="content gutter">
      <section class="card">
        <EmptyState :title="t('tags.notFound')" :text="t('tags.notFoundText')">
          <ui5-button v-if="canWrite && all.length" design="Emphasized" icon="add" @click="adding = true">{{ t('tags.addProjects') }}</ui5-button>
        </EmptyState>
      </section>
    </main>
    <TagProjectsDialog :open="adding" :tag="tag" :projects="all" @close="adding = false" />
  </template>
  <template v-else-if="index">
    <PageHeader :title="tag" :subtitle="t('tags.pageSubtitle')" :crumbs="[{ text: t('tags.breadcrumb'), to: '/tags' }]">
      <template #actions>
        <template v-if="canWrite">
          <ui5-button design="Emphasized" icon="add" @click="adding = true">{{ t('tags.addProjects') }}</ui5-button>
          <ui5-button icon="play" :disabled="busy" @click="testAll">{{ t('tags.testAll') }}</ui5-button>
          <ui5-button design="Transparent" icon="delete" :tooltip="t('tags.delete')" :accessible-name="t('tags.delete')" @click="deleting = true" />
        </template>
      </template>
      <template #facts>
        <div><div class="l">{{ t('tags.overall') }}</div><StatusBadge :status="status" large /></div>
        <div><div class="l">{{ t('tags.projectsLabel') }}</div><div class="v-big num">{{ members.length }}</div></div>
        <div class="mixfact"><div class="l">{{ t('tags.distribution') }}</div><StatusMix :counts="counts" /></div>
        <div><div class="l">{{ t('project.lastRun') }}</div><div class="v-big">{{ lastTest ? formatDate(lastTest, locale) : '–' }}</div></div>
      </template>
    </PageHeader>
    <TagProjectsDialog :open="adding" :tag="tag" :projects="all" @close="adding = false" />
    <ui5-dialog :open="deleting" :header-text="t('tags.deleteTitle')" state="Negative" @close="deleting = false">
      <p>{{ t('tags.deleteText', { tag, n: members.length }) }}</p>
      <div slot="footer" class="dfoot">
        <ui5-button design="Negative" @click="removeTag">{{ t('tags.deleteConfirm') }}</ui5-button>
        <ui5-button @click="deleting = false">{{ t('projectDialog.cancel') }}</ui5-button>
      </div>
    </ui5-dialog>

    <main class="content gutter">
      <ui5-message-strip v-if="status !== 'none' && counts.none" design="Information" :hide-close-button="true">
        {{ t('tags.notTestedHint', { n: counts.none }) }}
      </ui5-message-strip>
      <ProjectCards v-model:statuses="statuses" :projects="members" :summaries="summaries" :rules="rules" />

      <section class="tbl-wrap">
        <div class="toolbar"><h3>{{ t('projects.table', { n: rows.length }) }}</h3></div>
        <ui5-table @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell>{{ t('projects.colProject') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="10rem">{{ t('projectType.label') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="15rem">{{ t('projects.colStatus') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="7rem">{{ t('projects.colPassRate') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('projects.colLast') }}</ui5-table-header-cell>
            <ui5-table-header-cell v-if="canWrite" width="5rem"><span class="sr-only">{{ t('tags.remove') }}</span></ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="p in rows" :key="p.id" interactive :data-to="`/project/${p.id}`">
            <ui5-table-cell>
              <div class="stack">
                <router-link :to="`/project/${p.id}`" @click.stop><strong>{{ p.name }}</strong></router-link>
                <span class="cell2">{{ p.host }} · {{ p.owner }}/{{ p.repo }}</span>
              </div>
            </ui5-table-cell>
            <ui5-table-cell>{{ p.type ? t(`projectType.${p.type}`) : '–' }}</ui5-table-cell>
            <ui5-table-cell><div class="stack"><StatusBadge :status="p.status" /><StatusBuffer :run="latestRuns.get(p.id)" /></div></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ p.counts.score === undefined ? '–' : `${p.counts.score}%` }}</span></ui5-table-cell>
            <ui5-table-cell>
              <div v-if="p.at" class="stack">
                <span>{{ formatDate(p.at, locale) }}</span>
                <span class="cell2">{{ p.variantName ?? t('variants.builtin') }}</span>
              </div>
              <span v-else class="muted">{{ t('projects.neverTested') }}</span>
            </ui5-table-cell>
            <ui5-table-cell v-if="canWrite">
              <ui5-button design="Transparent" icon="decline" :tooltip="t('tags.removeNamed', { name: p.name })" :accessible-name="t('tags.removeNamed', { name: p.name })" @click.stop="untag(p.id, p.name)" />
            </ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>
    </main>
  </template>
  <ui5-busy-indicator v-else active size="L" />
</template>

<style scoped>
.stack { display: flex; flex-direction: column; }
.mixfact { min-width: 12rem; }
.l { color: var(--sapContent_LabelColor); font-size: .75rem; }
</style>
