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
import '@ui5/webcomponents/dist/Tag.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/add.js';
import '@ui5/webcomponents-icons/dist/play.js';
import '@ui5/webcomponents-icons/dist/task.js';
import '@ui5/webcomponents-icons/dist/show.js';
import '@ui5/webcomponents-icons/dist/hide.js';
import type { ProjectSummary, VariantsData } from '../../core/results';
import { estimateApiCost } from '../../core/apiCost';
import { ApiError } from '../api';
import { dataVersion, loadAllProjects, loadIndex, loadVariantsData } from '../data';
import { formatDate } from '../format';
import { flattenRuns, lastRunOfVariant } from '../logic';
import { activeJob, startEvaluation, toast, useFlavor } from '../state';
import PageHeader from '../components/PageHeader.vue';
import EmptyState from '../components/EmptyState.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const { canWrite } = useFlavor();
const variants = ref<VariantsData>();
const projects = ref<ProjectSummary[]>([]);
const error = ref(false);
const showApiCost = ref(false);

async function load(): Promise<void> {
  try {
    error.value = false;
    variants.value = await loadVariantsData();
    projects.value = await loadAllProjects(await loadIndex());
  } catch {
    error.value = true;
  }
}
onMounted(load);
watch(dataVersion, load);

const busy = computed(() => activeJob.job?.status === 'running' && !activeJob.dismissed);
const allRuns = computed(() => flattenRuns(projects.value));
const lastRun = (id: string): string | undefined => lastRunOfVariant(allRuns.value, id)?.run.at;
// A variant can be linked to projects on either platform, so the estimate assumes GitHub (the only platform modeled).
const apiCost = (v: VariantsData['variants'][number]): number | undefined => estimateApiCost(v.rules, 'github')?.total;

async function runLinked(id: string): Promise<void> {
  try {
    await startEvaluation({ variantId: id });
  } catch (e) {
    toast(e instanceof ApiError ? e.message : String(e), 'error');
  }
}
</script>

<template>
  <PageHeader :title="t('variants.title')" :subtitle="t('variants.subtitle')">
    <template #actions>
      <ui5-button v-if="canWrite" design="Emphasized" icon="add" @click="router.push('/variant/new')">{{ t('variants.create') }}</ui5-button>
    </template>
  </PageHeader>
  <main class="content gutter">
    <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ t('app.loadError') }} <a href="#" @click.prevent="load">{{ t('app.retry') }}</a></ui5-message-strip>
    <ui5-busy-indicator v-else-if="!variants" active size="L" />
    <section v-else class="tbl-wrap">
      <div class="toolbar">
        <h3>{{ t('variants.table', { n: variants.variants.length }) }}</h3>
        <ui5-button design="Transparent" :icon="showApiCost ? 'hide' : 'show'" :tooltip="showApiCost ? t('apiCost.hide') : t('apiCost.show')" :accessible-name="showApiCost ? t('apiCost.hide') : t('apiCost.show')" @click="showApiCost = !showApiCost" />
      </div>
      <EmptyState v-if="!variants.variants.length" :title="t('variants.title')" />
      <ui5-table v-else @row-click="openRow">
        <ui5-table-header-row slot="headerRow">
          <ui5-table-header-cell>{{ t('variants.colName') }}</ui5-table-header-cell>
          <ui5-table-header-cell width="10rem">{{ t('variants.colChecks') }}</ui5-table-header-cell>
          <ui5-table-header-cell width="7rem">{{ t('variants.colTolerance') }}</ui5-table-header-cell>
          <ui5-table-header-cell width="7rem">{{ t('variants.colProjects') }}</ui5-table-header-cell>
          <ui5-table-header-cell width="10rem">{{ t('variants.colLastRun') }}</ui5-table-header-cell>
          <ui5-table-header-cell v-if="showApiCost" width="9rem">{{ t('apiCost.column') }}</ui5-table-header-cell>
          <ui5-table-header-cell v-if="canWrite" width="16rem"><span class="sr-only">{{ t('variants.runLinked') }}</span></ui5-table-header-cell>
        </ui5-table-header-row>
        <ui5-table-row v-for="v in variants.variants" :key="v.id" interactive :data-to="`/variant/${v.id}`">
          <ui5-table-cell>
            <div class="stack">
              <span>
                <router-link :to="`/variant/${v.id}`" @click.stop><strong>{{ v.builtin ? t('variants.builtin') : v.name }}</strong></router-link>
                <ui5-tag v-if="v.builtin" design="Neutral" hide-state-icon>{{ t('variants.builtinTag') }}</ui5-tag>
              </span>
              <span v-if="v.description" class="cell2">{{ v.description }}</span>
            </div>
          </ui5-table-cell>
          <ui5-table-cell><span class="num">{{ v.counts.mandatory }} / {{ v.counts.optional }} / {{ v.counts.informative }}</span></ui5-table-cell>
          <ui5-table-cell><span class="num" :title="t('variants.tolTitle', { o: v.optionalTolerance ?? 0, i: v.infoTolerance })">{{ v.optionalTolerance ?? 0 }} / {{ v.infoTolerance }}</span></ui5-table-cell>
          <ui5-table-cell><span class="num">{{ v.builtin ? '–' : v.projects.length }}</span></ui5-table-cell>
          <ui5-table-cell>{{ lastRun(v.id) ? formatDate(lastRun(v.id)!, locale) : '–' }}</ui5-table-cell>
          <ui5-table-cell v-if="showApiCost"><span class="num" :title="t('apiCost.hint')">{{ apiCost(v) ?? '–' }}</span></ui5-table-cell>
          <ui5-table-cell v-if="canWrite">
            <ui5-button v-if="v.builtin" icon="task" @click.stop="router.push('/test?variant=default')">{{ t('variants.use') }}</ui5-button>
            <ui5-button v-else icon="play" :disabled="!v.projects.length || busy" @click.stop="runLinked(v.id)">{{ t('variants.runLinked') }}</ui5-button>
          </ui5-table-cell>
        </ui5-table-row>
      </ui5-table>
    </section>
  </main>
</template>

<style scoped>
.stack { display: flex; flex-direction: column; }
ui5-tag { margin-inline-start: .5rem; }
</style>
