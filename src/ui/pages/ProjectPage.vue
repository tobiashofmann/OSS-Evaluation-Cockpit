<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents-icons/dist/task.js';
import '@ui5/webcomponents-icons/dist/edit.js';
import '@ui5/webcomponents-icons/dist/delete.js';
import type { Counts, ProjectSummary, RulesData, RunDetail, VariantsData } from '../../core/results';
import { api } from '../api';
import { dataVersion, invalidateData, loadIndex, loadNotes, loadProject, loadRules, loadRun, loadVariantsData } from '../data';
import { renderMarkdown } from '../markdown';
import { formatDate } from '../format';
import { failedByType, hydrateResults } from '../logic';
import { activeJob, toast, useFlavor } from '../state';
import EmptyState from '../components/EmptyState.vue';
import NextSteps from '../components/NextSteps.vue';
import PageHeader from '../components/PageHeader.vue';
import ProjectDialog from '../components/ProjectDialog.vue';
import { closeProject } from '../openTabs';
import RunResults from '../components/RunResults.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StatusBuffer from '../components/StatusBuffer.vue';
import TagLinks from '../components/TagLinks.vue';
import TrendChart from '../components/TrendChart.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const props = defineProps<{ id: string }>();
const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const { canWrite } = useFlavor();
const project = ref<ProjectSummary>();
const variants = ref<VariantsData>();
const rules = ref<RulesData>();
const latestDetail = ref<RunDetail>();
const previousDetail = ref<RunDetail>();
const missing = ref(false);
const editing = ref(false);
const deleting = ref(false);
const notes = ref<string | null>(null);
const editingNotes = ref(false);
const draft = ref('');
const savingNotes = ref(false);
/** Tags of the project; they live in repos.json and reach the app through index.json (ADR-008). */
const tags = ref<string[]>([]);
const notesHtml = computed(() => (notes.value ? renderMarkdown(notes.value) : ''));

let loads = 0;
/** Loads all data of the project and shows it at once. A newer call wins, so data of two projects is never mixed. */
async function load(): Promise<void> {
  const current = ++loads;
  const id = props.id;
  try {
    const [summary, variantsData, notesText, index, rulesData] = await Promise.all([
      loadProject(id), loadVariantsData().catch(() => undefined), loadNotes(id), loadIndex().catch(() => undefined), loadRules().catch(() => undefined),
    ]);
    // Only the newest two run files are needed for the results table and the change column.
    const [first, second] = summary.runs;
    const [firstDetail, secondDetail] = await Promise.all([
      first ? loadRun(id, first.id).catch(() => undefined) : undefined,
      second ? loadRun(id, second.id).catch(() => undefined) : undefined,
    ]);
    if (current !== loads) return;
    missing.value = false;
    project.value = summary;
    variants.value = variantsData;
    notes.value = notesText;
    tags.value = index?.projects.find((p) => p.id === id)?.tags ?? [];
    rules.value = rulesData;
    latestDetail.value = firstDetail;
    previousDetail.value = secondDetail;
  } catch {
    if (current !== loads) return;
    project.value = undefined;
    missing.value = true;
  }
}
/** Unsaved notes of projects the user left while editing; they come back with the project. */
const drafts = new Map<string, string>();
// The page stays mounted when another project is opened, so nothing of the previous project may remain.
watch(() => props.id, (id, previous) => {
  if (previous !== undefined && editingNotes.value) drafts.set(previous, draft.value);
  draft.value = drafts.get(id) ?? '';
  editingNotes.value = drafts.delete(id);
  project.value = undefined;
  missing.value = false;
  void load();
}, { immediate: true });
watch(dataVersion, load);

const history = computed(() => project.value?.runs ?? []);
const latestResults = computed(() => (latestDetail.value ? hydrateResults(latestDetail.value, rules.value?.rules) : []));
const latest = computed(() => history.value[0]);
const busy = computed(() => activeJob.job?.status === 'running');
const linked = computed(() => (variants.value?.variants ?? []).filter((v) => !v.builtin && v.projects.includes(props.id)));
const variantName = (v?: string): string => v ?? t('variants.builtin');
const score = (c: Counts): string => {
  const s = c.score;
  return s === undefined ? '–' : `${s}%`;
};

const points = computed(() =>
  [...history.value].reverse().flatMap((h) => {
    const value = h.counts.score;
    return value === undefined ? [] : [{ label: formatDate(h.at, locale.value), value, status: h.status, runId: h.id }];
  }),
);
const openRun = (chartIndex: number): void => void router.push(`/project/${props.id}/run/${points.value[chartIndex]!.runId}`);

function startNotes(): void {
  draft.value = notes.value ?? '';
  editingNotes.value = true;
}
async function saveNotes(): Promise<void> {
  const id = props.id;
  const text = draft.value;
  savingNotes.value = true;
  try {
    await api.saveNotes(id, text);
    drafts.delete(id);
    // Another project may have been opened while the request ran.
    if (props.id === id) {
      notes.value = text.trim() === '' ? null : text;
      editingNotes.value = false;
    }
    toast(t('project.notesSaved'));
    invalidateData();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  } finally {
    savingNotes.value = false;
  }
}

async function remove(): Promise<void> {
  try {
    await api.deleteProject(props.id);
    deleting.value = false;
    closeProject(props.id);
    invalidateData();
    toast(t('project.deleted'));
    void router.push('/projects');
  } catch (e) {
    deleting.value = false;
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
</script>

<template>
  <EmptyState v-if="missing" :title="t('project.notFound')" />
  <template v-else-if="project">
    <PageHeader :title="project.name" :crumbs="[{ text: t('project.breadcrumb'), to: '/projects' }]">
      <template #tags>
        <ui5-tag design="Neutral" hide-state-icon>{{ project.platform === 'github' ? t('common.github') : t('common.gitlab') }}</ui5-tag>
        <ui5-tag v-if="project.type" design="Neutral" hide-state-icon>{{ t(`projectType.${project.type}`) }}</ui5-tag>
        <TagLinks v-if="tags.length" :tags="tags" class="htags" />
      </template>
      <template #subtitle>
        <a :href="project.url" target="_blank" rel="noopener noreferrer">{{ project.url.replace(/^https?:\/\//, '') }}</a>
        <span v-if="project.description" class="muted"> · {{ project.description }}</span>
      </template>
      <template #actions>
        <template v-if="canWrite">
          <ui5-button design="Emphasized" icon="task" :disabled="busy" @click="router.push(`/test/${id}`)">{{ t('project.testBtn') }}</ui5-button>
          <ui5-button design="Transparent" icon="edit" :tooltip="t('project.edit')" :accessible-name="t('project.edit')" @click="editing = true" />
          <ui5-button design="Transparent" icon="delete" :tooltip="t('project.delete')" :accessible-name="t('project.delete')" @click="deleting = true" />
        </template>
      </template>
      <template #facts>
        <div><div class="l">{{ t('project.status') }}</div><StatusBadge :status="latest?.status ?? 'none'" large /><StatusBuffer :run="latest" /></div>
        <div><div class="l" :title="t('legend.scoreText')">{{ t('project.passRate') }}</div><div class="score"><span class="v-big num">{{ latest ? score(latest.counts) : '–' }}</span><NextSteps v-if="latest" :run="latest" :results="latestResults" :rules="rules?.rules" /></div></div>
        <div>
          <div class="l">{{ t('project.lastRun') }}</div>
          <div v-if="latest" class="v-big"><router-link :to="`/project/${id}/run/${latest.id}`">{{ formatDate(latest.at, locale) }}</router-link></div>
          <div v-else class="v-big muted">–</div>
          <div v-if="latest" class="cell2">{{ variantName(latest.variantName) }}</div>
        </div>
        <div><div class="l">{{ t('project.runs') }}</div><div class="v-big num">{{ history.length }}</div></div>
      </template>
    </PageHeader>

    <ProjectDialog :open="editing" :project="{ id, name: project.name, url: project.url, type: project.type, description: project.description, tags }" @close="editing = false" />
    <ui5-dialog :open="deleting" :header-text="t('project.deleteTitle')" state="Negative" @close="deleting = false">
      <p>{{ t('project.deleteText', { name: project.name, n: history.length }) }}</p>
      <div slot="footer" class="dfoot">
        <ui5-button design="Negative" @click="remove">{{ t('project.deleteConfirm') }}</ui5-button>
        <ui5-button @click="deleting = false">{{ t('projectDialog.cancel') }}</ui5-button>
      </div>
    </ui5-dialog>

    <main class="content gutter">
      <ui5-message-strip v-if="busy" design="Information" :hide-close-button="true" class="row">
        <ui5-busy-indicator active size="S" /> {{ t('project.running') }}
      </ui5-message-strip>
      <ui5-message-strip v-if="latest?.error" design="Negative" :hide-close-button="true">{{ t('project.error', { reason: latest.error }) }}</ui5-message-strip>

      <section class="grp">
        <h3>{{ t('project.repository') }}</h3>
        <div class="grp-b form">
          <div><div class="l">{{ t('projectType.label') }}:</div>{{ project.type ? t(`projectType.${project.type}`) : '–' }}</div>
          <div><div class="l">{{ t('common.platform') }}:</div>{{ project.platform === 'github' ? t('common.github') : t('common.gitlab') }}</div>
          <div><div class="l">{{ t('common.host') }}:</div>{{ project.host }}</div>
          <div><div class="l">{{ t('project.owner') }}:</div>{{ project.owner }}</div>
          <div><div class="l">{{ t('project.repo') }}:</div>{{ project.repo }}</div>
          <div v-if="project.description"><div class="l">{{ t('projectDialog.description') }}:</div>{{ project.description }}</div>
          <div><div class="l">{{ t('tags.label') }}:</div><TagLinks v-if="tags.length" :tags="tags" /><span v-else class="muted">–</span></div>
        </div>
      </section>

      <section class="grp">
        <div class="grp-h">
          <h3>{{ t('project.notes') }}</h3>
          <ui5-button v-if="canWrite && !editingNotes" design="Transparent" icon="edit" @click="startNotes">{{ notes ? t('project.editNotes') : t('project.addNotes') }}</ui5-button>
        </div>
        <div class="grp-b">
          <template v-if="editingNotes">
            <ui5-textarea class="notes-edit" :value="draft" :rows="10" :placeholder="t('project.notesPlaceholder')" :accessible-name="t('project.notes')" @input="draft = ($event.target as HTMLTextAreaElement).value" />
            <p class="muted hint">{{ t('project.notesHint') }}</p>
            <div class="notes-actions">
              <ui5-button design="Emphasized" :disabled="savingNotes" @click="saveNotes">{{ t('projectDialog.save') }}</ui5-button>
              <ui5-button :disabled="savingNotes" @click="editingNotes = false">{{ t('projectDialog.cancel') }}</ui5-button>
            </div>
          </template>
          <!-- eslint-disable-next-line vue/no-v-html -- renderMarkdown escapes all HTML -->
          <div v-else-if="notes" class="notes" v-html="notesHtml" />
          <p v-else class="muted">{{ canWrite ? t('project.notesEmptyWrite') : t('project.notesEmpty') }}</p>
        </div>
      </section>

      <EmptyState v-if="!history.length" :title="t('project.neverTested')" :text="canWrite ? t('project.neverTestedWrite') : t('project.neverTestedRead')">
        <ui5-button v-if="canWrite" design="Emphasized" icon="task" :disabled="busy" @click="router.push(`/test/${id}`)">{{ t('project.testBtn') }}</ui5-button>
      </EmptyState>

      <template v-else>
        <section class="card">
          <div class="card-h"><h3>{{ t('project.trend') }}</h3><p>{{ t('project.trendSub') }}</p></div>
          <div class="card-b">
            <TrendChart v-if="points.length > 1" :points="points" @select="openRun" />
            <p v-else class="muted">{{ t('project.noTrend') }}</p>
          </div>
        </section>

        <section class="tbl-wrap">
          <div class="toolbar"><h3>{{ t('project.history', { n: history.length }) }}</h3></div>
          <ui5-table @row-click="openRow">
            <ui5-table-header-row slot="headerRow">
              <ui5-table-header-cell>{{ t('project.colDate') }}</ui5-table-header-cell>
              <ui5-table-header-cell>{{ t('project.colVariant') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="15rem">{{ t('project.colStatus') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="6rem">{{ t('project.colPassRate') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="9rem">{{ t('project.colFailed') }}</ui5-table-header-cell>
            </ui5-table-header-row>
            <ui5-table-row v-for="(h, i) in history.slice(0, 20)" :key="h.id" interactive :data-to="`/project/${id}/run/${h.id}`">
              <ui5-table-cell>
                <router-link :to="`/project/${id}/run/${h.id}`" @click.stop>{{ formatDate(h.at, locale, true) }}</router-link>
                <ui5-tag v-if="i === 0" design="Information" hide-state-icon>{{ t('common.latest') }}</ui5-tag>
              </ui5-table-cell>
              <ui5-table-cell>{{ variantName(h.variantName) }}</ui5-table-cell>
              <ui5-table-cell><StatusBadge :status="h.status" /></ui5-table-cell>
              <ui5-table-cell><span class="num">{{ score(h.counts) }}</span></ui5-table-cell>
              <ui5-table-cell>
                <span class="num" :title="t('project.failedHint')">{{ failedByType(h).mandatory }} / {{ failedByType(h).optional }} / {{ failedByType(h).informative }}</span>
              </ui5-table-cell>
            </ui5-table-row>
          </ui5-table>
        </section>
      </template>

      <section class="tbl-wrap">
        <div class="toolbar"><h3>{{ t('project.linkedVariants') }}</h3></div>
        <p v-if="!linked.length" class="muted pad">{{ t('project.noLinked') }}</p>
        <ui5-table v-else @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell>{{ t('variants.colName') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('variants.colChecks') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('variants.colProjects') }}</ui5-table-header-cell>
            <ui5-table-header-cell v-if="canWrite"><span class="sr-only">{{ t('project.testWithVariant') }}</span></ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="v in linked" :key="v.id" interactive :data-to="`/variant/${v.id}`">
            <ui5-table-cell><router-link :to="`/variant/${v.id}`" @click.stop><strong>{{ v.name }}</strong></router-link></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ v.counts.mandatory }} / {{ v.counts.optional }} / {{ v.counts.informative }}</span></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ v.projects.length }}</span></ui5-table-cell>
            <ui5-table-cell v-if="canWrite"><ui5-button icon="task" :disabled="busy" @click.stop="router.push(`/test/${id}/${v.id}`)">{{ t('project.testWithVariant') }}</ui5-button></ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>

      <template v-if="latestResults.length">
        <h2 class="h2">{{ t('project.results', { n: latestResults.length }) }}</h2>
        <RunResults :results="latestResults" :previous="previousDetail" :rules="rules?.rules" :platform="project?.platform" :project-type="project?.type" />
      </template>
    </main>
  </template>
  <ui5-busy-indicator v-else active size="L" />
</template>

<style scoped>
.h2 { margin: 0; font-size: 1rem; }
.htags { margin: 0; }
.score { display: flex; align-items: center; gap: .25rem; }
.row { display: flex; }
.pad { padding: 0 1rem 1rem; margin: 0; }
.form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr)); gap: 1rem; }
.form .l { color: var(--sapContent_LabelColor); font-size: .75rem; }
.grp-h h3 { margin: 0; padding: 1rem 1rem .5rem; font-size: 1rem; font-weight: 700; }
.grp-h { display: flex; align-items: center; justify-content: space-between; padding-inline-end: .5rem; }
.notes-edit { width: 100%; font-family: var(--font-mono); }
.notes-actions { display: flex; gap: .5rem; margin-top: .5rem; }
.hint { margin: .25rem 0 0; font-size: .75rem; }
.notes :deep(h2), .notes :deep(h3), .notes :deep(h4), .notes :deep(h5) { margin: 1rem 0 .375rem; }
.notes :deep(p), .notes :deep(ul), .notes :deep(ol), .notes :deep(blockquote), .notes :deep(pre) { margin: .5rem 0; }
.notes :deep(blockquote) { border-inline-start: 3px solid var(--sapList_BorderColor); padding-inline-start: .75rem; color: var(--sapContent_LabelColor); }
.notes :deep(code) { font-family: var(--font-mono); font-size: .8125rem; background: var(--sapShell_Background); border-radius: .25rem; padding: 0 .25rem; }
.notes :deep(pre) { background: var(--sapShell_Background); padding: .75rem; border-radius: .5rem; overflow-x: auto; }
.notes :deep(pre code) { background: none; padding: 0; }
</style>
