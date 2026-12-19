<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Wizard that adds the dependencies of a package.json as projects (ADR-007): choose the file, pick the dependencies
 * (by default only `dependencies`), optionally assign a tag, review and import. The server resolves the packages to
 * repositories through the npm registry; a repository with several packages becomes one project.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/CheckBox.js';
import '@ui5/webcomponents/dist/RadioButton.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/Icon.js';
import '@ui5/webcomponents/dist/FileUploader.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents/dist/Panel.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/Table.js';
import '@ui5/webcomponents/dist/TableRow.js';
import '@ui5/webcomponents/dist/TableCell.js';
import '@ui5/webcomponents/dist/TableHeaderRow.js';
import '@ui5/webcomponents/dist/TableHeaderCell.js';
import '@ui5/webcomponents-fiori/dist/Wizard.js';
import '@ui5/webcomponents-icons/dist/upload.js';
import '@ui5/webcomponents-icons/dist/accept.js';
import '@ui5/webcomponents-icons/dist/list.js';
import '@ui5/webcomponents-icons/dist/tag.js';
import '@ui5/webcomponents-icons/dist/checklist.js';
import { DEPENDENCY_KINDS, defaultProjectType, parsePackageJson, tagFromPackageName } from '../../core/packageJson';
import type { DependencyKind, Manifest } from '../../core/packageJson';
import { PROJECT_TYPES } from '../../core/projectTypes';
import type { ProjectType } from '../../core/projectTypes';
import { allTags, sameTag } from '../../core/tags';
import { api } from '../api';
import type { ResolvedImport } from '../api';
import { invalidateData, loadIndex } from '../data';
import { importTags, kindSelection, selectKind } from '../logic';
import { toast } from '../state';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const router = useRouter();

const STEPS = ['file', 'select', 'tag', 'review'] as const;
const ICONS = { file: 'upload', select: 'list', tag: 'tag', review: 'checklist' } as const;
const step = ref(0);
const busy = ref(false);
const error = ref('');

/** A file is being dragged over the drop zone. */
const dragging = ref(false);
const showPaste = ref(false);
const pasted = ref('');
const manifest = ref<Manifest>();
const resolved = ref<ResolvedImport>();
/** The manifest that `resolved` belongs to; going back and on again keeps the selection while it is unchanged. */
let resolvedFor: Manifest | undefined;
const selected = ref(new Set<string>());
const types = ref<Record<string, ProjectType>>({});

const assign = ref(true);
/** Valid tag made from the package name; prefills `tagName`, which the user can overwrite. */
const suggested = ref('');
const tagName = ref('');
const chosenExisting = ref<string[]>([]);
const knownTags = ref<string[]>([]);

watch(() => props.open, (open) => {
  if (!open) return;
  step.value = 0;
  busy.value = false;
  error.value = '';
  dragging.value = false;
  showPaste.value = false;
  pasted.value = '';
  manifest.value = undefined;
  resolved.value = undefined;
  resolvedFor = undefined;
  selected.value = new Set();
  types.value = {};
  assign.value = true;
  suggested.value = '';
  tagName.value = '';
  chosenExisting.value = [];
  loadIndex().then((index) => { knownTags.value = allTags(index.projects); }).catch(() => { knownTags.value = []; });
});

/** Reads the file content or pasted text and shows what was found. */
function read(text: string): void {
  const result = parsePackageJson(text);
  if ('error' in result) {
    manifest.value = undefined;
    error.value = t(`importPkg.error.${result.error}`);
    return;
  }
  error.value = '';
  manifest.value = result;
  suggested.value = tagFromPackageName(result.name) ?? '';
  tagName.value = suggested.value;
}
async function onFile(e: Event): Promise<void> {
  const file = (e.target as HTMLInputElement & { files: FileList | null }).files?.[0];
  if (!file) return;
  pasted.value = '';
  showPaste.value = false;
  read(await file.text());
}
function onPaste(e: Event): void {
  pasted.value = (e.target as HTMLTextAreaElement).value;
  if (pasted.value.trim()) read(pasted.value);
  else {
    manifest.value = undefined;
    error.value = '';
  }
}

const countByKind = computed(() => Object.fromEntries(DEPENDENCY_KINDS.map((k) => [k, manifest.value?.dependencies.filter((d) => d.kind === k).length ?? 0])) as Record<DependencyKind, number>);
const projects = computed(() => resolved.value?.projects ?? []);
/** Importable packages of the file; more than projects when a repository holds several of them. */
const packageCount = computed(() => projects.value.reduce((n, p) => n + p.packages.length, 0));
/** Label of a dependency type with its number of projects (not packages, which the first step counts). */
const kindLabel = (k: DependencyKind): string => {
  const n = projects.value.filter((p) => p.kind === k).length;
  return t('importPkg.kindCount', { kind: t(`importPkg.kind.${k}`), n }, n);
};
const kindsPresent = computed(() => DEPENDENCY_KINDS.filter((k) => projects.value.some((p) => p.kind === k)));

/** Resolves the dependencies on the server; by default only the `dependencies` are selected. */
async function resolve(): Promise<void> {
  if (!manifest.value) return;
  if (resolvedFor === manifest.value) {
    step.value = 1;
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    resolved.value = await api.resolveImport(manifest.value.dependencies);
    selected.value = selectKind(resolved.value.projects, new Set(), 'dependencies', true);
    types.value = Object.fromEntries(resolved.value.projects.map((p) => [p.id, defaultProjectType(p.kind)]));
    resolvedFor = manifest.value;
    step.value = 1;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

const toggle = (id: string, on: boolean): void => {
  const next = new Set(selected.value);
  if (on) next.add(id);
  else next.delete(id);
  selected.value = next;
};
const toggleKind = (kind: DependencyKind, on: boolean): void => { selected.value = selectKind(projects.value, selected.value, kind, on); };
const selectAll = (on: boolean): void => { selected.value = on ? new Set(projects.value.map((p) => p.id)) : new Set(); };
/** Sets the type of every project of a kind (the rows can still be changed one by one). */
const setKindType = (kind: DependencyKind, type: ProjectType): void => {
  types.value = { ...types.value, ...Object.fromEntries(projects.value.filter((p) => p.kind === kind).map((p) => [p.id, type])) };
};
const optionValue = (e: CustomEvent<{ selectedOption: HTMLElement }>): ProjectType => e.detail.selectedOption.dataset.value as ProjectType;

const chosen = computed(() => projects.value.filter((p) => selected.value.has(p.id)));
const chosenNew = computed(() => chosen.value.filter((p) => !p.existing));
const chosenExistingProjects = computed(() => chosen.value.filter((p) => p.existing));

const tagChoice = computed(() => importTags(assign.value ? [tagName.value, ...chosenExisting.value] : []));
const tagStepOk = computed(() => !assign.value || (tagChoice.value.tags.length > 0 && !tagChoice.value.dropped));
/** Tells what the entered name means: a suggestion, an existing tag or a new one. */
const tagHint = computed(() => {
  if (tagChoice.value.dropped) return t('tags.nameInvalid');
  const name = tagName.value.trim();
  if (!name) return tagChoice.value.tags.length ? '' : t('importPkg.tagMissing');
  if (knownTags.value.some((x) => sameTag(x, name))) return t('importPkg.tagKnown');
  return name === suggested.value ? t('importPkg.tagHint') : t('importPkg.tagNew');
});
const toggleExisting = (tag: string, on: boolean): void => {
  chosenExisting.value = on ? [...chosenExisting.value, tag] : chosenExisting.value.filter((x) => x !== tag);
};

const canNext = computed(() => !busy.value && (step.value === 0 ? manifest.value !== undefined : step.value === 1 ? chosen.value.length > 0 : step.value === 2 ? tagStepOk.value : false));
function next(): void {
  if (!canNext.value) return;
  if (step.value === 0) void resolve();
  else step.value++;
}
function back(): void {
  if (step.value > 0) step.value--;
}
/** Keeps the step in sync when the user picks an earlier step in the wizard header. */
function onStepChange(e: CustomEvent<{ step: HTMLElement }>): void {
  const i = Number(e.detail.step.dataset.index);
  if (Number.isInteger(i) && i <= step.value) step.value = i;
}

async function runImport(): Promise<void> {
  busy.value = true;
  error.value = '';
  try {
    const tags = tagChoice.value.tags;
    const res = await api.importProjects(chosen.value.map((p) => ({ url: p.url, type: types.value[p.id] ?? defaultProjectType(p.kind), npmPackage: p.npmPackage })), tags);
    invalidateData();
    toast(t('importPkg.done', { added: res.added.length, tagged: res.tagged.length, skipped: res.skipped.length }), res.skipped.length ? 'error' : 'info', 6000);
    emit('close');
    if (res.tags[0]) void router.push(`/tag/${encodeURIComponent(res.tags[0])}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ui5-dialog :open="open" class="wiz-dialog" :header-text="t('importPkg.title')" @close="emit('close')" @dragover.prevent @drop.prevent>
    <ui5-wizard content-layout="SingleStep" class="wiz" :accessible-name="t('importPkg.title')" @step-change="onStepChange">
      <ui5-wizard-step
        v-for="(s, i) in STEPS" :key="s" :data-index="i" :icon="ICONS[s]" :title-text="t(`importPkg.step.${s}`)"
        :selected="step === i" :disabled="i > step"
      >
        <ui5-message-strip v-if="error && step === i" design="Negative" :hide-close-button="true" class="msg">{{ error }}</ui5-message-strip>

        <!-- 1: file -->
        <div v-if="s === 'file'" class="pane">
          <ui5-file-uploader
            hide-input class="drop" :class="{ over: dragging, loaded: manifest }" accept=".json,application/json" :accessible-name="t('importPkg.dropTitle')"
            @change="onFile" @dragover.capture="dragging = true" @dragleave="dragging = false" @drop.capture="dragging = false"
          >
            <div class="drop-in">
              <ui5-icon :name="manifest ? 'accept' : 'upload'" class="drop-icon" />
              <div role="status" class="drop-text">
                <template v-if="manifest">
                  <strong class="drop-title">{{ manifest.name ?? t('importPkg.noName') }}</strong>
                  <span>{{ t('importPkg.found', { n: manifest.dependencies.length }) }}</span>
                  <span class="counts cell2">
                    <template v-for="k in DEPENDENCY_KINDS" :key="k"><span v-if="countByKind[k]">{{ t(`importPkg.kind.${k}`) }}: {{ countByKind[k] }}</span></template>
                  </span>
                </template>
                <template v-else>
                  <strong class="drop-title">{{ t('importPkg.dropTitle') }}</strong>
                  <span class="muted">{{ t('importPkg.fileIntro') }}</span>
                </template>
              </div>
              <ui5-button :design="manifest ? 'Default' : 'Emphasized'">{{ manifest ? t('importPkg.chooseOther') : t('importPkg.choose') }}</ui5-button>
            </div>
          </ui5-file-uploader>
          <ui5-button design="Transparent" class="paste-toggle" @click="showPaste = !showPaste">{{ showPaste ? t('importPkg.pasteHide') : t('importPkg.paste') }}</ui5-button>
          <ui5-textarea v-if="showPaste" id="ip-paste" class="mono" :value="pasted" :rows="6" :accessible-name="t('importPkg.pastePlaceholder')" :placeholder="t('importPkg.pastePlaceholder')" @input="onPaste" />
          <div v-if="busy" class="row"><ui5-busy-indicator active size="S" /> {{ t('importPkg.resolving', { n: manifest?.dependencies.length ?? 0 }) }}</div>
        </div>

        <!-- 2: select -->
        <div v-else-if="s === 'select'" class="pane">
          <p>
            <strong>{{ t(packageCount > projects.length ? 'importPkg.combined' : 'importPkg.notCombined', { packages: packageCount, projects: projects.length }) }}</strong>
            <template v-if="resolved?.unresolved.length">{{ ' ' }}{{ t('importPkg.leftOut', { n: resolved.unresolved.length }) }}</template>
            <span class="muted">{{ ' ' }}{{ t('importPkg.selectIntro') }}</span>
          </p>
          <div class="kinds" role="group" :aria-label="t('importPkg.byKind')">
            <div v-for="k in kindsPresent" :key="k" class="kind">
              <ui5-checkbox
                :text="kindLabel(k)"
                :checked="kindSelection(projects, selected, k) === 'all'" :indeterminate="kindSelection(projects, selected, k) === 'some'"
                @change="toggleKind(k, ($event.target as HTMLInputElement).checked)"
              />
              <ui5-select class="ktype" :accessible-name="t('importPkg.typeFor', { kind: t(`importPkg.kind.${k}`) })" @change="setKindType(k, optionValue($event))">
                <ui5-option v-for="pt in PROJECT_TYPES" :key="pt" :data-value="pt" :selected="pt === defaultProjectType(k)">{{ t(`projectType.${pt}`) }}</ui5-option>
              </ui5-select>
            </div>
            <div class="allnone">
              <ui5-button design="Transparent" @click="selectAll(true)">{{ t('importPkg.selectAll') }}</ui5-button>
              <ui5-button design="Transparent" @click="selectAll(false)">{{ t('importPkg.selectNone') }}</ui5-button>
            </div>
          </div>
          <p v-if="!projects.length" class="muted">{{ t('importPkg.nothing') }}</p>
          <ui5-table v-else class="tbl" overflow-mode="Popin">
            <ui5-table-header-row slot="headerRow" sticky>
              <ui5-table-header-cell width="4.5rem"><span class="sr-only">{{ t('importPkg.colSelect') }}</span></ui5-table-header-cell>
              <ui5-table-header-cell min-width="12rem">{{ t('projects.colProject') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="10rem">{{ t('importPkg.colKind') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="11rem">{{ t('projectType.label') }}</ui5-table-header-cell>
              <ui5-table-header-cell width="12rem">{{ t('importPkg.colState') }}</ui5-table-header-cell>
            </ui5-table-header-row>
            <ui5-table-row v-for="p in projects" :key="p.id">
              <ui5-table-cell><ui5-checkbox :checked="selected.has(p.id)" :accessible-name="t('importPkg.selectNamed', { name: `${p.owner}/${p.repo}` })" @change="toggle(p.id, ($event.target as HTMLInputElement).checked)" /></ui5-table-cell>
              <ui5-table-cell>
                <div class="stack">
                  <strong>{{ p.owner }}/{{ p.repo }}</strong>
                  <span class="cell2">{{ p.packages.map((x) => x.name).join(', ') }}</span>
                </div>
              </ui5-table-cell>
              <ui5-table-cell>{{ t(`importPkg.kind.${p.kind}`) }}</ui5-table-cell>
              <ui5-table-cell>
                <span v-if="p.existing" class="muted">–</span>
                <ui5-select v-else class="rtype" :accessible-name="t('importPkg.typeNamed', { name: `${p.owner}/${p.repo}` })" @change="types = { ...types, [p.id]: optionValue($event) }">
                  <ui5-option v-for="pt in PROJECT_TYPES" :key="pt" :data-value="pt" :selected="pt === types[p.id]">{{ t(`projectType.${pt}`) }}</ui5-option>
                </ui5-select>
              </ui5-table-cell>
              <ui5-table-cell>
                <span v-if="p.existing" class="cell2">{{ t('importPkg.existing', { name: p.existing }) }}</span>
                <span v-else>{{ t('importPkg.new') }}</span>
              </ui5-table-cell>
            </ui5-table-row>
          </ui5-table>
          <ui5-panel v-if="resolved?.unresolved.length" collapsed :header-text="t('importPkg.unresolved', { n: resolved.unresolved.length })">
            <ul class="plain">
              <li v-for="u in resolved.unresolved" :key="u.name"><strong>{{ u.name }}</strong> <span class="cell2">{{ u.spec }} · {{ t(`importPkg.kind.${u.kind}`) }}</span> – {{ t(`importPkg.reason.${u.reason}`) }}</li>
            </ul>
          </ui5-panel>
        </div>

        <!-- 3: tag -->
        <div v-else-if="s === 'tag'" class="pane">
          <p class="muted">{{ t('importPkg.tagIntro') }}</p>
          <div role="radiogroup" :aria-label="t('importPkg.assign')" class="radios">
            <ui5-radio-button name="ip-assign" :text="t('importPkg.assignYes')" :checked="assign" @change="assign = true" />
            <ui5-radio-button name="ip-assign" :text="t('importPkg.assignNo')" :checked="!assign" @change="assign = false" />
          </div>
          <template v-if="assign">
            <div class="field">
              <ui5-label for="ip-tag" show-colon>{{ t('importPkg.tagName') }}</ui5-label>
              <ui5-input id="ip-tag" class="tag-in" :value="tagName" :maxlength="40" :placeholder="t('tags.namePlaceholder')" :value-state="tagChoice.dropped ? 'Negative' : 'None'" @input="tagName = ($event.target as HTMLInputElement).value" />
              <p class="hint" :class="{ bad: !tagStepOk }" role="status">{{ tagHint }}</p>
            </div>
            <div v-if="knownTags.length" class="field">
              <ui5-label show-colon>{{ t('importPkg.tagExisting') }}</ui5-label>
              <div class="existing">
                <ui5-checkbox v-for="tag in knownTags" :key="tag" :text="tag" :checked="chosenExisting.includes(tag)" @change="toggleExisting(tag, ($event.target as HTMLInputElement).checked)" />
              </div>
            </div>
          </template>
        </div>

        <!-- 4: review -->
        <div v-else class="pane">
          <dl class="review">
            <dt>{{ t('importPkg.reviewNew') }}</dt>
            <dd>
              {{ chosenNew.length }}
              <span v-if="chosenNew.length" class="cell2">({{ PROJECT_TYPES.map((pt) => `${chosenNew.filter((p) => types[p.id] === pt).length} ${t(`projectType.${pt}`)}`).join(' · ') }})</span>
            </dd>
            <dt>{{ t('importPkg.reviewExisting') }}</dt><dd>{{ chosenExistingProjects.length }}</dd>
            <dt>{{ t('tags.label') }}:</dt><dd>{{ tagChoice.tags.length ? tagChoice.tags.join(', ') : t('importPkg.tagNone') }}</dd>
            <dt>{{ t('importPkg.reviewSkipped') }}</dt><dd>{{ (projects.length - chosen.length) + (resolved?.unresolved.length ?? 0) }}</dd>
          </dl>
          <p class="muted">{{ t('importPkg.reviewHint') }}</p>
        </div>
      </ui5-wizard-step>
    </ui5-wizard>
    <div slot="footer" class="dfoot">
      <ui5-busy-indicator v-if="busy" active size="S" />
      <span class="spacer" />
      <ui5-button v-if="step > 0" :disabled="busy" @click="back">{{ t('importPkg.back') }}</ui5-button>
      <ui5-button v-if="step < STEPS.length - 1" design="Emphasized" :disabled="!canNext" @click="next">{{ t('importPkg.next') }}</ui5-button>
      <ui5-button v-else design="Emphasized" :disabled="busy || !chosen.length" @click="runImport">{{ t('importPkg.import', { n: chosen.length }) }}</ui5-button>
      <ui5-button design="Transparent" @click="emit('close')">{{ t('projectDialog.cancel') }}</ui5-button>
    </div>
  </ui5-dialog>
</template>

<style scoped>
.wiz-dialog { width: min(64rem, 95vw); height: min(46rem, 90vh); }
.wiz-dialog::part(content) { padding: 0; }
.wiz { height: 100%; }
.pane { display: flex; flex-direction: column; gap: 1rem; padding: .5rem 0; }
.pane p { margin: 0; }
.field { display: flex; flex-direction: column; gap: .25rem; }
.mono { width: 100%; font-family: var(--font-mono); }
.row { display: flex; align-items: center; gap: .5rem; }
.drop { width: 100%; }
.drop-in { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; box-sizing: border-box; min-height: 18rem; padding: 2rem 1.5rem; text-align: center; border: 2px dashed var(--sapField_BorderColor); border-radius: 1rem; background: var(--sapField_Background); }
.drop:hover .drop-in, .drop.over .drop-in { border-color: var(--sapContent_FocusColor); background: var(--sapList_Hover_Background); }
.drop.loaded .drop-in { border-style: solid; }
.drop-icon { width: 3.5rem; height: 3.5rem; color: var(--sapContent_IconColor); }
.drop.loaded .drop-icon { color: var(--sapPositiveTextColor); }
.drop-text { display: flex; flex-direction: column; align-items: center; gap: .375rem; max-width: 36rem; }
.drop-title { font-size: 1.25rem; overflow-wrap: anywhere; }
.paste-toggle { align-self: center; }
.allnone { display: flex; margin-inline-start: auto; }
.tag-in { width: min(24rem, 100%); }
.counts { display: flex; flex-wrap: wrap; justify-content: center; gap: .25rem 1rem; }
.kinds { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; }
.kind { display: flex; align-items: center; gap: .25rem; max-width: 100%; }
.kind ui5-checkbox { flex: 0 1 auto; min-width: 0; }
.ktype { flex: 0 1 10rem; min-width: 8rem; }
.rtype { width: 10rem; }
.stack { display: flex; flex-direction: column; }
.tbl { border: 1px solid var(--sapList_BorderColor); }
.plain { margin: 0; padding-inline-start: 1.25rem; }
.radios { display: flex; flex-wrap: wrap; gap: 1rem; }
.existing { display: flex; flex-wrap: wrap; gap: 0 1rem; }
.hint { margin: 0; font-size: .75rem; color: var(--sapContent_LabelColor); }
.hint.bad { color: var(--st-red-text); }
.review { display: grid; grid-template-columns: max-content 1fr; gap: .5rem 1.5rem; margin: 0; }
.review dt { color: var(--sapContent_LabelColor); }
.review dd { margin: 0; font-weight: 700; }
.msg { margin-bottom: .5rem; }
</style>
