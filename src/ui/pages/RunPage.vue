<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents-icons/dist/delete.js';
import '@ui5/webcomponents-icons/dist/navigation-left-arrow.js';
import '@ui5/webcomponents-icons/dist/navigation-right-arrow.js';
import '@ui5/webcomponents-icons/dist/refresh.js';
import '@ui5/webcomponents-icons/dist/favorite.js';
import type { ProjectSummary, RulesData, RunDetail } from '../../core/results';
import { ADHOC_VARIANT_ID, DEFAULT_VARIANT_ID } from '../../core/variants';
import { ApiError, api } from '../api';
import { dataVersion, invalidateData, loadProject, loadRules, loadRun } from '../data';
import { formatDate } from '../format';
import { hydrateResults, scoreDelta } from '../logic';
import { activeJob, startEvaluation, toast, useFlavor } from '../state';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import RunResults from '../components/RunResults.vue';
import SaveVariantDialog from '../components/SaveVariantDialog.vue';
import StatusBadge from '../components/StatusBadge.vue';

const props = defineProps<{ id: string; runId: string }>();
const { t, locale } = useI18n();
const router = useRouter();
const { canWrite } = useFlavor();
const project = ref<ProjectSummary>();
const detail = ref<RunDetail>();
const previousDetail = ref<RunDetail>();
const deleting = ref(false);
const rules = ref<RulesData>();
const missing = ref(false);
const saveOpen = ref(false);
const saveError = ref('');

let loads = 0;
/** Loads the project and the rule texts. A newer call wins, so an older answer never replaces the shown project. */
async function load(): Promise<void> {
  const current = ++loads;
  try {
    missing.value = false;
    const [summary, rulesData] = await Promise.all([loadProject(props.id), loadRules().catch(() => undefined)]);
    if (current !== loads) return;
    project.value = summary;
    rules.value = rulesData;
  } catch {
    if (current === loads) missing.value = true;
  }
}
watch(() => props.id, load, { immediate: true });
watch(dataVersion, load);

const runs = computed(() => project.value?.runs ?? []);
/** Position of this run in the project's run list (0 = newest). `latest` is an alias for the newest run. */
const i = computed(() => (props.runId === 'latest' ? 0 : runs.value.findIndex((r) => r.id === props.runId)));
const run = computed(() => runs.value[i.value]);
const previousLine = computed(() => runs.value[i.value + 1]);
const nextLine = computed(() => (i.value > 0 ? runs.value[i.value - 1] : undefined));

// Only the files of this run and of the previous run are loaded. If another run is opened meanwhile, the answer is dropped.
watch([run, previousLine], async ([r, prev], _before, onCleanup) => {
  let outdated = false;
  onCleanup(() => { outdated = true; });
  detail.value = undefined;
  previousDetail.value = undefined;
  if (!r) return;
  const [current, previous] = await Promise.all([
    loadRun(props.id, r.id).catch(() => undefined),
    prev ? loadRun(props.id, prev.id).catch(() => undefined) : undefined,
  ]);
  if (outdated) return;
  detail.value = current;
  previousDetail.value = previous;
}, { immediate: true });
const results = computed(() => (detail.value ? hydrateResults(detail.value, rules.value?.rules) : []));
const busy = computed(() => activeJob.job?.status === 'running');
const score = computed(() => run.value?.counts.score);
const delta = computed(() => scoreDelta(score.value, previousLine.value?.counts.score));
const variantId = computed(() => run.value?.variantId ?? DEFAULT_VARIANT_ID);
const variantLabel = computed(() => run.value?.variantName ?? t('variants.builtin'));
const isAdHoc = computed(() => variantId.value === ADHOC_VARIANT_ID);
const MESSAGE = { green: 'Positive', blue: 'Information', yellow: 'Critical', red: 'Negative', none: 'Information' } as const;

/** Passed and total checks per type, and how many failed. */
const kpis = computed(() =>
  ([1, 2, 3] as const).map((prio) => {
    const list = results.value.filter((r) => r.prio === prio);
    return { prio, passed: list.filter((r) => r.result).length, total: list.length, failed: list.filter((r) => !r.result).length };
  }),
);
const go = (target: { id: string } | undefined): void => {
  if (target) void router.push(`/project/${props.id}/run/${target.id}`);
};

async function runAgain(): Promise<void> {
  if (!run.value) return;
  const body = isAdHoc.value
    ? { projectIds: [props.id], adHoc: { rules: detail.value?.settings ?? {}, infoTolerance: run.value.infoTolerance ?? 0, optionalTolerance: run.value.optionalTolerance ?? 0 } }
    : { projectIds: [props.id], variantId: variantId.value };
  try {
    await startEvaluation(body, (job) => {
      if (job.status !== 'done') return;
      const status = (Object.keys(job.summary ?? {})[0] ?? 'none') as 'green';
      toast(t('test.completed', { status: t(`status.${status}`) }));
      void router.push(`/project/${props.id}/run/latest`);
    });
  } catch (e) {
    toast(e instanceof ApiError ? e.message : String(e), 'error');
  }
}

async function removeRun(): Promise<void> {
  deleting.value = false;
  if (!run.value) return;
  try {
    await api.deleteRun(props.id, run.value.id);
    toast(t('run.deleted'));
    invalidateData();
    void router.push(`/project/${props.id}`);
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}

async function saveAsVariant(v: { name: string; description: string }): Promise<void> {
  if (!run.value) return;
  saveError.value = '';
  try {
    await api.createVariant({
      name: v.name, description: v.description || undefined, infoTolerance: run.value.infoTolerance ?? 0, optionalTolerance: run.value.optionalTolerance ?? 0,
      rules: detail.value?.settings ?? {}, projects: [props.id], relabelRun: { projectId: props.id, at: run.value.at },
    });
    saveOpen.value = false;
    toast(t('test.saved'));
    invalidateData();
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <EmptyState v-if="missing || (project && !run)" :title="t('run.notFound')" />
  <template v-else-if="project && run">
    <PageHeader
      :title="t('run.title', { date: formatDate(run.at, locale, true) })"
      :subtitle="t('run.subtitle', { i: runs.length - i, n: runs.length, project: project.name })"
      :crumbs="[{ text: t('nav.results'), to: '/results' }, { text: project.name, to: `/project/${id}` }]"
    >
      <template #tags><ui5-tag v-if="i === 0" design="Information" hide-state-icon>{{ t('run.latest') }}</ui5-tag></template>
      <template #actions>
        <ui5-button icon="navigation-left-arrow" :disabled="!previousLine" @click="go(previousLine)">{{ t('run.previous') }}</ui5-button>
        <ui5-button icon="navigation-right-arrow" icon-end :disabled="!nextLine" @click="go(nextLine)">{{ t('run.next') }}</ui5-button>
        <template v-if="canWrite">
          <ui5-button v-if="isAdHoc && detail?.settings" icon="favorite" @click="saveOpen = true">{{ t('run.saveAsVariant') }}</ui5-button>
          <ui5-button design="Emphasized" icon="refresh" :disabled="busy" @click="runAgain">{{ t('run.again') }}</ui5-button>
          <ui5-button design="Transparent" icon="delete" :tooltip="t('run.deleteRun')" :accessible-name="t('run.deleteRun')" @click="deleting = true" />
        </template>
      </template>
      <template #facts>
        <div><div class="l">{{ t('project.status') }}</div><StatusBadge :status="run.status" large /></div>
        <div>
          <div class="l" :title="t('legend.scoreText')">{{ t('project.passRate') }}</div>
          <div class="v-big num">
            {{ score === undefined ? '–' : `${score}%` }}
            <small v-if="delta !== undefined" :class="delta > 0 ? 'up' : delta < 0 ? 'down' : 'muted'">{{ delta > 0 ? '+' : '' }}{{ delta }} {{ t('run.pts') }}</small>
          </div>
        </div>
        <div>
          <div class="l">{{ t('run.variant') }}</div>
          <div class="v-big"><router-link v-if="variantId !== DEFAULT_VARIANT_ID && !isAdHoc" :to="`/variant/${variantId}`">{{ variantLabel }}</router-link><span v-else>{{ variantLabel }}</span></div>
        </div>
        <div><div class="l">{{ t('run.optTolerance') }}</div><div class="v-big num">{{ run.optionalTolerance ?? 0 }}</div></div>
        <div><div class="l">{{ t('run.tolerance') }}</div><div class="v-big num">{{ run.infoTolerance ?? 0 }}</div></div>
      </template>
    </PageHeader>
    <SaveVariantDialog :open="saveOpen" :error="saveError" :summary="t('test.saveSummary', { n: Object.keys(rules?.rules ?? {}).length - Object.values(detail?.settings ?? {}).filter((o) => o.enabled === false).length, tol: run.infoTolerance ?? 0, opt: run.optionalTolerance ?? 0 })" @close="saveOpen = false" @save="saveAsVariant" />

    <ui5-dialog :open="deleting" :header-text="t('run.deleteTitle')" state="Negative" @close="deleting = false">
      <p>{{ t('run.deleteText', { date: formatDate(run.at, locale, true) }) }}</p>
      <div slot="footer" class="dfoot">
        <ui5-button design="Negative" @click="removeRun">{{ t('project.deleteConfirm') }}</ui5-button>
        <ui5-button @click="deleting = false">{{ t('projectDialog.cancel') }}</ui5-button>
      </div>
    </ui5-dialog>

    <main class="content gutter">
      <ui5-message-strip :design="MESSAGE[run.status]" :hide-close-button="true">{{ t(`status.${run.status}Text`) }}</ui5-message-strip>
      <div class="kpis">
        <div v-for="k in kpis" :key="k.prio" class="kpi">
          <div class="t">{{ t(`prio.${k.prio}`) }}</div>
          <div class="cell2">{{ t('run.kpiFailedN', { n: k.failed }) }}</div>
          <div class="v num">{{ k.passed }}<small> / {{ k.total }}</small></div>
        </div>
      </div>
      <RunResults :results="results" :previous="previousDetail" :rules="rules?.rules" :platform="project?.platform" :project-type="project?.type" />
    </main>
  </template>
  <ui5-busy-indicator v-else active size="L" />
</template>

<style scoped>
.kpi small { font-size: 1rem; color: var(--sapContent_LabelColor); }
.v-big small { font-size: .8125rem; font-weight: 700; margin-inline-start: .375rem; }
.up { color: var(--st-green-text); }
.down { color: var(--st-red-text); }
</style>
