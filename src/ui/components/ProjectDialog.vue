<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import '@ui5/webcomponents/dist/MultiInput.js';
import '@ui5/webcomponents/dist/Token.js';
import '@ui5/webcomponents/dist/SuggestionItem.js';
import { PUBLIC_HOSTS } from '../../core/hosts';
import type { ProjectType } from '../../core/projectTypes';
import { parseRepoUrl } from '../../core/repoUrl';
import { MAX_TAGS_PER_PROJECT, allTags, canonicalTag, isTag, sameTag } from '../../core/tags';
import { ApiError, api } from '../api';
import { invalidateData, loadIndex } from '../data';
import { toast } from '../state';
import ProjectTypeSelect from './ProjectTypeSelect.vue';

/** Fields of an existing project when editing. */
export interface EditableProject {
  id: string;
  name: string;
  url: string;
  type?: ProjectType;
  description?: string;
  tags?: string[];
}

const props = defineProps<{ open: boolean; project?: EditableProject }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();
const { t } = useI18n();

const url = ref('');
const name = ref('');
const description = ref('');
const type = ref<ProjectType | ''>('');
const error = ref('');
const busy = ref(false);
const tags = ref<string[]>([]);
const tagText = ref('');
const tagError = ref('');
/** Tags already used by any project, offered as suggestions. */
const knownTags = ref<string[]>([]);
const editing = computed(() => props.project !== undefined);

watch(() => props.open, (open) => {
  if (!open) return;
  url.value = props.project?.url ?? '';
  name.value = props.project?.name ?? '';
  description.value = props.project?.description ?? '';
  type.value = props.project?.type ?? '';
  tags.value = [...(props.project?.tags ?? [])];
  tagText.value = '';
  tagError.value = '';
  error.value = '';
  loadIndex().then((index) => { knownTags.value = allTags(index.projects); }).catch(() => { knownTags.value = []; });
});

/**
 * Turns the text of the tag field into a token, in the spelling already in use.
 * @returns `false` if the text is not a valid tag or the project has the most tags already
 */
function addTag(): boolean {
  const text = tagText.value.trim().replace(/\s+/g, ' ');
  tagError.value = '';
  if (!text) return true;
  if (!isTag(text)) {
    tagError.value = t('tags.nameInvalid');
    return false;
  }
  if (!tags.value.some((x) => sameTag(x, text))) {
    if (tags.value.length >= MAX_TAGS_PER_PROJECT) {
      tagError.value = t('tags.tooMany', { n: MAX_TAGS_PER_PROJECT });
      return false;
    }
    tags.value = [...tags.value, canonicalTag(knownTags.value, text)];
  }
  tagText.value = '';
  return true;
}
function onTagChange(e: Event): void {
  tagText.value = (e.target as HTMLInputElement).value;
  addTag();
}
function onTokenDelete(e: CustomEvent<{ tokens: { text: string }[] }>): void {
  const gone = e.detail.tokens.map((x) => x.text);
  tags.value = tags.value.filter((x) => !gone.includes(x));
}
const suggestions = computed(() => knownTags.value.filter((k) => !tags.value.some((x) => sameTag(x, k))));

const parsed = computed(() => (url.value.trim() ? parseRepoUrl(url.value) : undefined));
/** Live feedback below the URL field: what was recognized, or what is wrong. */
const hint = computed(() => {
  const p = parsed.value;
  if (!p) return { ok: false, text: '' };
  if ('error' in p) return { ok: false, text: t(`projectDialog.error.${p.error}`) };
  if (p.host !== PUBLIC_HOSTS[p.platform] || !p.baseUrl.startsWith('https://')) return { ok: false, text: t('projectDialog.error.customHost') };
  return { ok: true, text: t('projectDialog.recognized', { platform: t(`common.${p.platform}`), path: `${p.owner}/${p.repo}` }) };
});
const canSave = computed(() => !busy.value && type.value !== '' && (editing.value ? name.value.trim() !== '' : hint.value.ok));

async function save(): Promise<void> {
  if (!addTag()) return;
  busy.value = true;
  error.value = '';
  try {
    let id: string;
    if (props.project) {
      id = (await api.updateProject(props.project.id, { name: name.value, type: type.value || undefined, description: description.value, tags: tags.value })).id;
      toast(t('projectDialog.saved'));
    } else {
      id = (await api.addProject({ url: url.value, type: type.value, name: name.value, description: description.value, tags: tags.value })).id;
      toast(t('projectDialog.added'));
    }
    invalidateData();
    emit('saved', id);
    emit('close');
  } catch (e) {
    if (e instanceof ApiError && e.code === 'duplicate') error.value = t('projectDialog.error.duplicate', { name: String(e.extra.existing ?? '') });
    else if (e instanceof ApiError && ['invalid', 'unsupported', 'incomplete'].includes(e.code)) error.value = t(`projectDialog.error.${e.code}`);
    else if (e instanceof ApiError && e.code === 'custom-host') error.value = t('projectDialog.error.customHost');
    else error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ui5-dialog :open="open" :header-text="editing ? t('projectDialog.editTitle') : t('projectDialog.addTitle')" @close="emit('close')">
    <div class="body">
      <form class="form" @submit.prevent="save">
        <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ error }}</ui5-message-strip>
        <div class="field">
          <ui5-label for="pd-url" required show-colon>{{ t('projectDialog.url') }}</ui5-label>
          <ui5-input id="pd-url" class="full" :value="url" :disabled="editing" :placeholder="t('projectDialog.urlPlaceholder')" :value-state="url && !hint.ok && !editing ? 'Negative' : 'None'" required @input="url = ($event.target as HTMLInputElement).value" />
          <span v-if="hint.text" class="hint" :class="{ bad: !hint.ok }" role="status">{{ hint.text }}</span>
          <span v-else-if="editing" class="hint muted">{{ t('projectDialog.urlLocked') }}</span>
        </div>
        <div class="field">
          <ui5-label for="pd-type" required show-colon>{{ t('projectType.label') }}</ui5-label>
          <ProjectTypeSelect id="pd-type" v-model="type" />
        </div>
        <div class="field">
          <ui5-label for="pd-name" show-colon>{{ t('projectDialog.name') }}</ui5-label>
          <ui5-input id="pd-name" class="full" :value="name" :placeholder="parsed && !('error' in parsed) ? `${parsed.owner}/${parsed.repo}` : t('projectDialog.namePlaceholder')" @input="name = ($event.target as HTMLInputElement).value" />
        </div>
        <div class="field">
          <ui5-label for="pd-desc" show-colon>{{ t('projectDialog.description') }}</ui5-label>
          <ui5-textarea id="pd-desc" class="full" :value="description" :rows="3" @input="description = ($event.target as HTMLTextAreaElement).value" />
        </div>
      </form>
      <!-- Outside the form: UI5 inputs submit their form on Enter, but Enter here turns the text into a tag. -->
      <div class="field">
        <ui5-label for="pd-tags" show-colon>{{ t('tags.label') }}</ui5-label>
        <ui5-multi-input
          id="pd-tags" class="full" :value="tagText" show-suggestions filter="Contains" :maxlength="40" :placeholder="t('tags.inputPlaceholder')"
          :value-state="tagError ? 'Negative' : 'None'"
          @input="tagText = ($event.target as HTMLInputElement).value" @change="onTagChange" @token-delete="onTokenDelete"
        >
          <ui5-token v-for="tag in tags" :key="tag" slot="tokens" :text="tag" />
          <ui5-suggestion-item v-for="tag in suggestions" :key="tag" :text="tag" />
          <div slot="valueStateMessage">{{ tagError }}</div>
        </ui5-multi-input>
        <span class="hint muted">{{ t('tags.inputHint') }}</span>
      </div>
    </div>
    <div slot="footer" class="dfoot">
      <ui5-button design="Emphasized" :disabled="!canSave" @click="save">{{ editing ? t('projectDialog.save') : t('projectDialog.add') }}</ui5-button>
      <ui5-button @click="emit('close')">{{ t('projectDialog.cancel') }}</ui5-button>
    </div>
  </ui5-dialog>
</template>

<style scoped>
.body { display: flex; flex-direction: column; gap: 1rem; min-width: min(30rem, 80vw); }
.form { display: flex; flex-direction: column; gap: 1rem; }
.field { display: flex; flex-direction: column; gap: .25rem; }
.full { width: 100%; }
.hint { font-size: .75rem; color: var(--st-green-text); }
.hint.bad { color: var(--st-red-text); }
.hint.muted { color: var(--sapContent_LabelColor); }
</style>
