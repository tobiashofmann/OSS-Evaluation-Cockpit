<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/SegmentedButton.js';
import '@ui5/webcomponents/dist/SegmentedButtonItem.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents-icons/dist/task.js';
import '@ui5/webcomponents-icons/dist/favorite.js';
import { parseRepoUrl } from '../../core/repoUrl';
import type { RulesData, VariantInfo } from '../../core/results';
import { DEFAULT_VARIANT_ID, countByType, diffVariant } from '../../core/variants';
import type { Config } from '../../core/types';
import { ApiError, api } from '../api';
import type { ProjectEntry } from '../api';
import { dataVersion, invalidateData, loadRules, loadVariantsData } from '../data';
import type { ProjectType } from '../../core/projectTypes';
import { clone, rulesForType } from '../logic';
import { startEvaluation, toast, useFlavor } from '../state';
import CheckEditor from '../components/CheckEditor.vue';
import type { CheckSettings } from '../components/CheckEditor.vue';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import ProjectTypeSelect from '../components/ProjectTypeSelect.vue';
import SaveVariantDialog from '../components/SaveVariantDialog.vue';
import ScoringEditor from '../components/ScoringEditor.vue';

const props = defineProps<{ projectId?: string; variantId?: string }>();
const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const { canWrite, ready } = useFlavor();

const rules = ref<RulesData>();
const variants = ref<VariantInfo[]>([]);
const projects = ref<ProjectEntry[]>([]);
const mode = ref<'list' | 'url'>('list');
const projectId = ref(props.projectId ?? '');
const url = ref('');
const name = ref('');
const description = ref('');
const newType = ref<ProjectType | ''>('');
const variantId = ref(props.variantId ?? (typeof route.query.variant === 'string' ? route.query.variant : DEFAULT_VARIANT_ID));
const effective = ref<CheckSettings>({});
const tolerance = ref(0);
const optTolerance = ref(0);
const baseline = ref('');
const running = ref(false);
const saving = ref(false);
const saveError = ref('');
const runError = ref('');

const snapshot = (): string => JSON.stringify({ e: effective.value, t: tolerance.value, o: optTolerance.value });
const variant = computed(() => variants.value.find((v) => v.id === variantId.value));
const modified = computed(() => snapshot() !== baseline.value);
const base = computed<Config>(() => ({ rules: rules.value?.rules ?? {} }) as Config);
const selectedTotal = computed(() => counts.value.mandatory + counts.value.optional + counts.value.informative);
const parsed = computed(() => (url.value.trim() ? parseRepoUrl(url.value) : undefined));
const project = computed(() => projects.value.find((p) => p.id === projectId.value));
/** Type of the project to be tested; unknown until a project or a type is chosen. */
const testedType = computed(() => (mode.value === 'list' ? project.value?.type : newType.value || undefined));
/** Selected checks per type, without those that do not apply to the project type. */
const counts = computed(() => {
  const selected = Object.fromEntries(Object.entries(rules.value?.rules ?? {}).map(([id, r]) => [id, { ...r, enabled: effective.value[id]?.enabled ?? false }]));
  return countByType({ rules: rulesForType(selected, rules.value?.rules, testedType.value) } as Config);
});
const canRun = computed(() => !running.value && selectedTotal.value > 0 && (mode.value === 'list' ? projectId.value !== '' : !!parsed.value && !('error' in parsed.value) && newType.value !== ''));
const diff = (): ReturnType<typeof diffVariant> => diffVariant(base.value, effective.value);

function applyVariant(id: string): void {
  const v = variants.value.find((x) => x.id === id) ?? variants.value[0];
  if (!v) return;
  variantId.value = v.id;
  effective.value = clone(v.rules);
  tolerance.value = v.infoTolerance;
  optTolerance.value = v.optionalTolerance ?? 0;
  baseline.value = snapshot();
}

/**
 * Loads the data and applies the chosen variant.
 * @param keepEdits put unsaved changes of the checks and the scoring back on top of the variant
 */
async function load(keepEdits = false): Promise<void> {
  rules.value = await loadRules();
  // Without `variants.json` this is the built-in variant only.
  variants.value = (await loadVariantsData()).variants;
  if (canWrite.value) projects.value = (await api.projects()).projects;
  const draft = keepEdits && modified.value ? { e: effective.value, t: tolerance.value, o: optTolerance.value } : undefined;
  applyVariant(variantId.value);
  if (!draft) return;
  // The variant comes first, so checks that are new in the configuration are not missing.
  effective.value = { ...effective.value, ...draft.e };
  tolerance.value = draft.t;
  optTolerance.value = draft.o;
}
onMounted(async () => {
  await load();
});
// Data is also reloaded when an evaluation ends, for example a failed one that is to be repeated.
watch(dataVersion, () => void load(true));
watch(() => props.projectId, (id) => {
  if (id) projectId.value = id;
});

const onProject = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => {
  projectId.value = e.detail.selectedOption.dataset.value ?? '';
};
const onVariant = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => applyVariant(e.detail.selectedOption.dataset.value ?? DEFAULT_VARIANT_ID);
const onMode = (e: CustomEvent<{ selectedItems: HTMLElement[] }>): void => {
  mode.value = (e.detail.selectedItems[0]?.dataset.value ?? 'list') as 'list' | 'url';
};
const saveDialog = ref(false);

/** Makes sure the project exists (URL mode adds it first) and returns its id. */
async function ensureProject(): Promise<string> {
  if (mode.value === 'list') return projectId.value;
  try {
    return (await api.addProject({ url: url.value, type: newType.value, name: name.value, description: description.value })).id;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'duplicate' && typeof e.extra.id === 'string') return e.extra.id; // use the existing project
    throw e;
  }
}

async function run(): Promise<void> {
  running.value = true;
  runError.value = '';
  try {
    const id = await ensureProject();
    const body = modified.value
      ? { projectIds: [id], adHoc: { rules: diff(), infoTolerance: tolerance.value, optionalTolerance: optTolerance.value } }
      : { projectIds: [id], variantId: variantId.value };
    await startEvaluation(body, (job) => {
      running.value = false;
      if (job.status === 'done') {
        const status = (Object.keys(job.summary ?? {})[0] ?? 'none') as 'green';
        toast(t('test.completed', { status: t(`status.${status}`) }));
        void router.push(`/project/${id}/run/latest`);
      }
    });
  } catch (e) {
    running.value = false;
    runError.value = e instanceof Error ? e.message : String(e);
  }
}

async function saveAsVariant(v: { name: string; description: string }): Promise<void> {
  saving.value = true;
  saveError.value = '';
  try {
    const pid = await ensureProject().catch(() => projectId.value);
    const created = await api.createVariant({ name: v.name, description: v.description || undefined, infoTolerance: tolerance.value, optionalTolerance: optTolerance.value, rules: diff(), projects: pid ? [pid] : [] });
    saveDialog.value = false;
    toast(t('test.saved'));
    invalidateData();
    await new Promise((r) => setTimeout(r, 0));
    await load();
    applyVariant(created.id);
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}

async function updateVariant(): Promise<void> {
  try {
    await api.updateVariant(variantId.value, { rules: diff(), infoTolerance: tolerance.value, optionalTolerance: optTolerance.value });
    toast(t('test.updated'));
    invalidateData();
  } catch (e) {
    runError.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <PageHeader :title="t('test.title')" :subtitle="t('test.subtitle')" :crumbs="[{ text: t('project.breadcrumb'), to: '/projects' }]" />
  <main class="content gutter">
    <EmptyState v-if="ready && !canWrite" :title="t('test.title')" :text="t('test.needServer')" />
    <template v-else-if="rules">
      <ui5-message-strip v-if="runError" design="Negative" :hide-close-button="true">{{ runError }}</ui5-message-strip>

      <section class="grp">
        <h3>{{ t('test.groupProject') }}</h3>
        <div class="grp-b stackv">
          <ui5-segmented-button :accessible-name="t('test.groupProject')" @selection-change="onMode">
            <ui5-segmented-button-item data-value="list" :selected="mode === 'list'">{{ t('test.modeList') }}</ui5-segmented-button-item>
            <ui5-segmented-button-item data-value="url" :selected="mode === 'url'">{{ t('test.modeUrl') }}</ui5-segmented-button-item>
          </ui5-segmented-button>
          <div v-if="mode === 'list'" class="row2">
            <div class="field">
              <ui5-label for="tp-project" required show-colon>{{ t('test.project') }}</ui5-label>
              <ui5-select id="tp-project" class="sel" :accessible-name="t('test.project')" @change="onProject">
                <ui5-option data-value="" :selected="!projectId">{{ t('test.pickProject') }}</ui5-option>
                <ui5-option v-for="p in [...projects].sort((a, b) => a.name.localeCompare(b.name))" :key="p.id" :data-value="p.id" :selected="p.id === projectId">{{ p.name }}</ui5-option>
              </ui5-select>
            </div>
            <div v-if="project" class="field">
              <span class="l">{{ t('test.repository') }}</span>
              <a :href="`https://${project.id.split('__')[0]}/${project.owner}/${project.repo}`" target="_blank" rel="noopener noreferrer">{{ project.id.split('__')[0] }}/{{ project.owner }}/{{ project.repo }}</a>
            </div>
          </div>
          <div v-else class="stackv">
            <div class="field">
              <ui5-label for="tp-url" required show-colon>{{ t('projectDialog.url') }}</ui5-label>
              <ui5-input id="tp-url" class="wide" :value="url" :placeholder="t('projectDialog.urlPlaceholder')" @input="url = ($event.target as HTMLInputElement).value" />
              <span v-if="parsed" class="hint" :class="{ bad: 'error' in parsed }">
                {{ 'error' in parsed ? t(`projectDialog.error.${parsed.error}`) : t('test.urlParsed', { platform: t(`common.${parsed.platform}`), path: `${parsed.owner}/${parsed.repo}` }) }}
              </span>
            </div>
            <div class="field">
              <ui5-label for="tp-type" required show-colon>{{ t('projectType.label') }}</ui5-label>
              <ProjectTypeSelect id="tp-type" v-model="newType" />
            </div>
            <div class="field">
              <ui5-label for="tp-name" show-colon>{{ t('projectDialog.name') }}</ui5-label>
              <ui5-input id="tp-name" class="wide" :value="name" :placeholder="parsed && !('error' in parsed) ? `${parsed.owner}/${parsed.repo}` : t('projectDialog.namePlaceholder')" @input="name = ($event.target as HTMLInputElement).value" />
            </div>
            <div class="field">
              <ui5-label for="tp-desc" show-colon>{{ t('projectDialog.description') }}</ui5-label>
              <ui5-textarea id="tp-desc" class="wide" :value="description" :rows="2" @input="description = ($event.target as HTMLTextAreaElement).value" />
            </div>
          </div>
        </div>
      </section>

      <section class="grp">
        <h3>{{ t('test.groupVariant') }}</h3>
        <div class="grp-b stackv">
          <div class="row3">
            <div class="field">
              <ui5-label for="tp-variant" show-colon>{{ t('test.variant') }}</ui5-label>
              <ui5-select id="tp-variant" class="sel" :accessible-name="t('test.variant')" @change="onVariant">
                <ui5-option v-for="v in variants" :key="v.id" :data-value="v.id" :selected="v.id === variantId">{{ v.builtin ? t('variants.builtin') : v.name }}</ui5-option>
              </ui5-select>
            </div>
            <div class="field"><span class="l">{{ t('test.selectedChecks') }}</span><span>{{ t('test.selectedCounts', { m: counts.mandatory, o: counts.optional, i: counts.informative }) }}</span></div>
            <div class="field"><span class="l">{{ t('test.state') }}</span><span>{{ modified ? t('test.modified') : t('test.unchanged') }}</span></div>
          </div>
          <p v-if="variant?.description" class="muted">{{ variant.description }}</p>
        </div>
      </section>

      <CheckEditor v-model="effective" :rules="rules.rules" :project-type="testedType" />
      <ScoringEditor v-model="tolerance" v-model:optional="optTolerance" />

      <div class="footer" role="region" :aria-label="t('test.footer')">
        <span v-if="running" class="inf"><ui5-busy-indicator active size="S" /> {{ t('test.running') }}</span>
        <span v-else>{{ t('test.selectedTotal', { n: selectedTotal }) }}</span>
        <span class="spacer" />
        <ui5-button v-if="variant && !variant.builtin && modified" :disabled="running" @click="updateVariant">{{ t('test.updateVariant') }}</ui5-button>
        <ui5-button icon="favorite" :disabled="running || selectedTotal === 0" @click="saveDialog = true">{{ t('test.saveAsVariant') }}</ui5-button>
        <ui5-button design="Emphasized" icon="task" :disabled="!canRun" @click="run">{{ t('test.run') }}</ui5-button>
      </div>
      <SaveVariantDialog :open="saveDialog" :error="saveError" :busy="saving" :summary="t('test.saveSummary', { n: selectedTotal, tol: tolerance, opt: optTolerance })" @close="saveDialog = false" @save="saveAsVariant" />
    </template>
    <ui5-busy-indicator v-else active size="L" />
  </main>
</template>

<style scoped>
.stackv { display: flex; flex-direction: column; gap: 1rem; }
.stackv > ui5-segmented-button { align-self: flex-start; }
.row2, .row3 { display: flex; flex-wrap: wrap; gap: 1.5rem 3rem; align-items: flex-start; }
.field { display: flex; flex-direction: column; gap: .25rem; }
.l { color: var(--sapContent_LabelColor); }
.sel { min-width: 16rem; }
.wide { width: min(36rem, 100%); }
.hint { font-size: .75rem; color: var(--st-green-text); }
.hint.bad { color: var(--st-red-text); }
.inf { display: inline-flex; align-items: center; gap: .5rem; }
</style>
