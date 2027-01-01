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
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/play.js';
import '@ui5/webcomponents-icons/dist/duplicate.js';
import '@ui5/webcomponents-icons/dist/delete.js';
import '@ui5/webcomponents-icons/dist/decline.js';
import '@ui5/webcomponents-icons/dist/show.js';
import '@ui5/webcomponents-icons/dist/hide.js';
import type { IndexData, ProjectSummary, RulesData, VariantInfo } from '../../core/results';
import type { Config } from '../../core/types';
import { estimateApiCost } from '../../core/apiCost';
import { DEFAULT_VARIANT_ID, diffVariant } from '../../core/variants';
import { ApiError, api } from '../api';
import { dataVersion, invalidateData, loadAllProjects, loadIndex, loadRules, loadVariantsData } from '../data';
import { formatDate } from '../format';
import { clone, flattenRuns, lastRunOfVariant } from '../logic';
import { activeJob, startEvaluation, toast, useFlavor } from '../state';
import CheckEditor from '../components/CheckEditor.vue';
import type { CheckSettings } from '../components/CheckEditor.vue';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import ScoringEditor from '../components/ScoringEditor.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useRowNavigation } from '../composables/useRowNavigation';

const props = defineProps<{ id: string }>();
const { t, locale } = useI18n();
const router = useRouter();
const openRow = useRowNavigation();
const { canWrite } = useFlavor();

const isNew = computed(() => props.id === 'new');
const rules = ref<RulesData>();
const variants = ref<VariantInfo[]>([]);
const index = ref<IndexData>();
const projects = ref<ProjectSummary[]>([]);
const missing = ref(false);
const name = ref('');
const description = ref('');
const effective = ref<CheckSettings>({});
const tolerance = ref(0);
const optTolerance = ref(0);
const baseline = ref('');
const linkChoice = ref('');
const error = ref('');
const deleting = ref(false);
const showApiCost = ref(false);

const snap = (): string => JSON.stringify([name.value, description.value, effective.value, tolerance.value, optTolerance.value]);
const stored = computed(() => variants.value.find((v) => v.id === props.id));
const builtin = computed(() => props.id === DEFAULT_VARIANT_ID);
const editable = computed(() => canWrite.value && !builtin.value);
const dirty = computed(() => snap() !== baseline.value);
const busy = computed(() => activeJob.job?.status === 'running' && !activeJob.dismissed);
const base = computed<Config>(() => ({ rules: rules.value?.rules ?? {} }) as Config);
const linked = computed(() => stored.value?.projects ?? []);
// A variant can be linked to projects on either platform, so the estimate assumes GitHub (the only platform modeled).
const apiCost = computed(() => estimateApiCost(effective.value, 'github'));

function reset(): void {
  const defaults = variants.value.find((v) => v.id === DEFAULT_VARIANT_ID);
  const source = isNew.value ? defaults : stored.value;
  if (!source) {
    missing.value = !isNew.value;
    return;
  }
  missing.value = false;
  name.value = isNew.value ? '' : source.builtin ? t('variants.builtin') : source.name;
  description.value = isNew.value ? '' : (source.description ?? '');
  effective.value = clone(source.rules);
  tolerance.value = isNew.value ? 0 : source.infoTolerance;
  optTolerance.value = isNew.value ? 0 : (source.optionalTolerance ?? 0);
  baseline.value = snap();
}

async function load(keepEdits = false): Promise<void> {
  const draft = keepEdits && dirty.value ? { n: name.value, d: description.value, e: clone(effective.value), t: tolerance.value, o: optTolerance.value } : undefined;
  rules.value = await loadRules();
  variants.value = (await loadVariantsData()).variants;
  index.value = await loadIndex();
  projects.value = await loadAllProjects(index.value);
  const before = baseline.value;
  reset();
  if (draft) {
    name.value = draft.n; description.value = draft.d; effective.value = draft.e; tolerance.value = draft.t; optTolerance.value = draft.o;
    baseline.value = before;
  }
}
onMounted(() => void load());
watch(() => props.id, () => void load());
watch(dataVersion, () => void load(true));

const allRuns = computed(() => flattenRuns(projects.value));
/** Latest run of a project with this variant, as shown in the table of linked projects. */
const lastRunOf = (projectId: string): { at: string; status: ProjectSummary['runs'][number]['status']; score?: number } | undefined => {
  const r = lastRunOfVariant(allRuns.value, props.id, projectId);
  return r ? { at: r.run.at, status: r.run.status, score: r.run.counts.score } : undefined;
};
const projectById = (id: string): { id: string; name: string } | undefined => index.value?.projects.find((p) => p.id === id);
const linkable = computed(() => (index.value?.projects ?? []).filter((p) => !linked.value.includes(p.id)));

const diff = (): ReturnType<typeof diffVariant> => diffVariant(base.value, effective.value);

async function save(): Promise<void> {
  error.value = '';
  try {
    if (isNew.value) {
      const created = await api.createVariant({ name: name.value, description: description.value || undefined, infoTolerance: tolerance.value, optionalTolerance: optTolerance.value, rules: diff(), projects: [] });
      toast(t('variants.saved'));
      invalidateData();
      void router.replace(`/variant/${created.id}`);
    } else {
      // An empty description is sent too: the server keeps fields that are missing.
      await api.updateVariant(props.id, { name: name.value, description: description.value, infoTolerance: tolerance.value, optionalTolerance: optTolerance.value, rules: diff() });
      toast(t('variants.saved'));
      baseline.value = snap();
      invalidateData();
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}
const discard = (): void => reset();

async function link(): Promise<void> {
  if (!linkChoice.value) return;
  try {
    await api.linkProject(props.id, linkChoice.value);
    linkChoice.value = '';
    invalidateData();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
async function unlink(projectId: string): Promise<void> {
  try {
    await api.unlinkProject(props.id, projectId);
    invalidateData();
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
async function runLinked(): Promise<void> {
  try {
    await startEvaluation({ variantId: props.id });
  } catch (e) {
    toast(e instanceof ApiError ? e.message : String(e), 'error');
  }
}
async function duplicate(): Promise<void> {
  try {
    const copy = await api.createVariant({ name: t('variants.copyOf', { name: name.value }), description: description.value || undefined, infoTolerance: tolerance.value, optionalTolerance: optTolerance.value, rules: diff(), projects: [] });
    toast(t('variants.saved'));
    invalidateData();
    void router.push(`/variant/${copy.id}`);
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
async function remove(): Promise<void> {
  deleting.value = false;
  try {
    await api.deleteVariant(props.id);
    toast(t('variants.deleted'));
    invalidateData();
    void router.push('/variants');
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
  }
}
const onLinkChoice = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => {
  linkChoice.value = e.detail.selectedOption.dataset.value ?? '';
};
</script>

<template>
  <EmptyState v-if="missing" :title="t('variants.notFound')" />
  <template v-else-if="rules">
    <PageHeader :title="isNew ? t('variants.newTitle') : name || stored?.name || ''" :subtitle="builtin ? t('variants.builtinNote') : description" :crumbs="[{ text: t('nav.variants'), to: '/variants' }]">
      <template #actions>
        <template v-if="editable && !isNew">
          <ui5-button design="Emphasized" icon="play" :disabled="!linked.length || dirty || busy" @click="runLinked">{{ t('variants.runLinkedN', { n: linked.length }) }}</ui5-button>
          <ui5-button icon="duplicate" @click="duplicate">{{ t('variants.duplicate') }}</ui5-button>
          <ui5-button design="Transparent" icon="delete" :tooltip="t('project.delete')" :accessible-name="t('project.delete')" @click="deleting = true" />
        </template>
      </template>
    </PageHeader>
    <ui5-dialog :open="deleting" :header-text="t('variants.deleteTitle')" state="Negative" @close="deleting = false">
      <p>{{ t('variants.deleteText', { name }) }}</p>
      <div slot="footer" class="dfoot">
        <ui5-button design="Negative" @click="remove">{{ t('project.deleteConfirm') }}</ui5-button>
        <ui5-button @click="deleting = false">{{ t('projectDialog.cancel') }}</ui5-button>
      </div>
    </ui5-dialog>

    <main class="content gutter">
      <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ error }}</ui5-message-strip>

      <section class="grp">
        <h3>{{ t('variants.general') }}</h3>
        <div class="grp-b form">
          <div class="field">
            <ui5-label for="vn" required show-colon>{{ t('projectDialog.name') }}</ui5-label>
            <ui5-input id="vn" class="full" :value="name" :readonly="!editable" required @input="name = ($event.target as HTMLInputElement).value" />
          </div>
          <div class="field">
            <ui5-label for="vd" show-colon>{{ t('projectDialog.description') }}</ui5-label>
            <ui5-textarea id="vd" class="full" :value="description" :readonly="!editable" :rows="2" @input="description = ($event.target as HTMLTextAreaElement).value" />
          </div>
        </div>
      </section>

      <div class="apicost-bar">
        <ui5-button design="Transparent" :icon="showApiCost ? 'hide' : 'show'" :tooltip="showApiCost ? t('apiCost.hide') : t('apiCost.show')" :accessible-name="showApiCost ? t('apiCost.hide') : t('apiCost.show')" @click="showApiCost = !showApiCost" />
        <span v-if="showApiCost && apiCost" class="cell2" :title="t('apiCost.hint')">{{ t('apiCost.total', { n: apiCost.total }) }}</span>
      </div>
      <CheckEditor v-model="effective" :rules="rules.rules" :readonly="!editable" :show-api-cost="showApiCost" />
      <ScoringEditor v-model="tolerance" v-model:optional="optTolerance" :readonly="!editable" />

      <section v-if="!isNew && !builtin" class="tbl-wrap">
        <div class="toolbar">
          <h3>{{ t('variants.linkedProjects') }}</h3>
          <div v-if="canWrite" class="linkbar">
            <ui5-select :accessible-name="t('variants.linkSelect')" @change="onLinkChoice">
              <ui5-option data-value="" :selected="!linkChoice">{{ t('variants.linkSelect') }}</ui5-option>
              <ui5-option v-for="p in linkable" :key="p.id" :data-value="p.id" :selected="linkChoice === p.id">{{ p.name }}</ui5-option>
            </ui5-select>
            <ui5-button :disabled="!linkChoice" @click="link">{{ t('variants.link') }}</ui5-button>
          </div>
        </div>
        <p v-if="!linked.length" class="muted pad">{{ t('variants.noLinked') }}</p>
        <ui5-table v-else @row-click="openRow">
          <ui5-table-header-row slot="headerRow">
            <ui5-table-header-cell>{{ t('projects.colProject') }}</ui5-table-header-cell>
            <ui5-table-header-cell>{{ t('variants.lastRunWith') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="15rem">{{ t('project.colStatus') }}</ui5-table-header-cell>
            <ui5-table-header-cell width="6rem">{{ t('project.colPassRate') }}</ui5-table-header-cell>
            <ui5-table-header-cell v-if="canWrite" width="5rem"><span class="sr-only">{{ t('variants.unlink') }}</span></ui5-table-header-cell>
          </ui5-table-header-row>
          <ui5-table-row v-for="pid in linked" :key="pid" interactive :data-to="`/project/${pid}`">
            <ui5-table-cell><router-link :to="`/project/${pid}`" @click.stop><strong>{{ projectById(pid)?.name ?? pid }}</strong></router-link></ui5-table-cell>
            <ui5-table-cell>{{ lastRunOf(pid) ? formatDate(lastRunOf(pid)!.at, locale, true) : '–' }}</ui5-table-cell>
            <ui5-table-cell><StatusBadge :status="lastRunOf(pid)?.status ?? 'none'" /></ui5-table-cell>
            <ui5-table-cell><span class="num">{{ lastRunOf(pid)?.score === undefined ? '–' : `${lastRunOf(pid)!.score}%` }}</span></ui5-table-cell>
            <ui5-table-cell v-if="canWrite">
              <ui5-button design="Transparent" icon="decline" :tooltip="t('variants.unlink')" :accessible-name="t('variants.unlink')" @click.stop="unlink(pid)" />
            </ui5-table-cell>
          </ui5-table-row>
        </ui5-table>
      </section>

      <div v-if="editable && (dirty || isNew)" class="footer" role="region" :aria-label="t('test.footer')">
        <span>{{ isNew ? t('variants.newVariant') : t('variants.unsaved') }}</span>
        <span class="spacer" />
        <ui5-button design="Emphasized" :disabled="!name.trim()" @click="save">{{ t('projectDialog.save') }}</ui5-button>
        <ui5-button @click="discard">{{ t('variants.discard') }}</ui5-button>
      </div>
    </main>
  </template>
  <ui5-busy-indicator v-else active size="L" />
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: 1rem; }
.field { display: flex; flex-direction: column; gap: .25rem; }
.full { width: 100%; }
.linkbar { display: flex; gap: .5rem; flex-wrap: wrap; }
.apicost-bar { display: flex; align-items: center; gap: .5rem; }
.pad { padding: 0 1rem 1rem; margin: 0; }
</style>
