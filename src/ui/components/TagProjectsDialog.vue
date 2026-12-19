<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Adds a tag to several projects (ADR-008). Without `tag` the dialog creates a new tag and asks for its name; with
 * `tag` it adds more projects to that tag.
 */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/CheckBox.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import type { IndexProject } from '../../core/results';
import { hasTag, isTag } from '../../core/tags';
import { api } from '../api';
import { invalidateData } from '../data';
import { toast } from '../state';

const props = defineProps<{ open: boolean; tag?: string; projects: readonly IndexProject[] }>();
const emit = defineEmits<{ close: []; saved: [tag: string] }>();
const { t } = useI18n();

const name = ref('');
const query = ref('');
const selected = ref<string[]>([]);
const error = ref('');
const busy = ref(false);

watch(() => props.open, (open) => {
  if (!open) return;
  name.value = '';
  query.value = '';
  selected.value = [];
  error.value = '';
});

const tagName = computed(() => (props.tag ?? name.value.trim().replace(/\s+/g, ' ')));
const nameOk = computed(() => isTag(tagName.value));
/** Projects that do not carry the tag yet, filtered by the search text. */
const candidates = computed(() => {
  const q = query.value.toLowerCase();
  return props.projects.filter((p) => !(tagName.value && hasTag(p, tagName.value)) && `${p.name} ${p.owner}/${p.repo}`.toLowerCase().includes(q));
});
const canSave = computed(() => !busy.value && nameOk.value && selected.value.length > 0);

function toggle(id: string, on: boolean): void {
  selected.value = on ? [...selected.value, id] : selected.value.filter((x) => x !== id);
}

async function save(): Promise<void> {
  if (!canSave.value) return;
  busy.value = true;
  error.value = '';
  try {
    const res = await api.tagProjects(tagName.value, selected.value.filter((id) => candidates.value.some((p) => p.id === id)));
    toast(t('tags.added', { n: selected.value.length, tag: res.tag }));
    invalidateData();
    emit('saved', res.tag);
    emit('close');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ui5-dialog :open="open" :header-text="tag ? t('tags.addTitle', { tag }) : t('tags.newTitle')" @close="emit('close')">
    <div class="form">
      <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ error }}</ui5-message-strip>
      <div v-if="!tag" class="field">
        <ui5-label for="td-name" required show-colon>{{ t('tags.name') }}</ui5-label>
        <ui5-input id="td-name" class="full" :value="name" :maxlength="40" :placeholder="t('tags.namePlaceholder')" :value-state="name && !nameOk ? 'Negative' : 'None'" required @input="name = ($event.target as HTMLInputElement).value">
          <div slot="valueStateMessage">{{ t('tags.nameInvalid') }}</div>
        </ui5-input>
        <span class="hint muted">{{ t('tags.nameHint') }}</span>
      </div>
      <div class="field">
        <ui5-label for="td-search" show-colon>{{ t('tags.projects') }}</ui5-label>
        <ui5-input id="td-search" class="full" :value="query" :placeholder="t('common.search')" :accessible-name="t('common.search')" @input="query = ($event.target as HTMLInputElement).value" />
        <p v-if="!candidates.length" class="muted">{{ t('tags.noCandidates') }}</p>
        <ul v-else class="list">
          <li v-for="p in candidates" :key="p.id">
            <ui5-checkbox :checked="selected.includes(p.id)" :text="p.name" @change="toggle(p.id, ($event.target as HTMLInputElement).checked)" />
            <span class="cell2">{{ p.owner }}/{{ p.repo }}</span>
          </li>
        </ul>
      </div>
    </div>
    <div slot="footer" class="dfoot">
      <span class="muted">{{ t('tags.selected', { n: selected.length }) }}</span>
      <span class="spacer" />
      <ui5-button design="Emphasized" :disabled="!canSave" @click="save">{{ t('tags.addBtn') }}</ui5-button>
      <ui5-button @click="emit('close')">{{ t('projectDialog.cancel') }}</ui5-button>
    </div>
  </ui5-dialog>
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: 1rem; min-width: min(30rem, 80vw); }
.field { display: flex; flex-direction: column; gap: .25rem; }
.full { width: 100%; }
.hint { font-size: .75rem; }
.list { list-style: none; margin: 0; padding: 0; max-height: 18rem; overflow-y: auto; border: 1px solid var(--sapList_BorderColor); border-radius: .25rem; }
.list li { display: flex; align-items: center; gap: .5rem; padding-inline-end: .75rem; border-bottom: 1px solid var(--sapList_BorderColor); }
.list li:last-child { border-bottom: 0; }
.list .cell2 { margin-inline-start: auto; }
</style>
