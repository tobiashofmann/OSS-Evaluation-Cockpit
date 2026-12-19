<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Input.js';
import '@ui5/webcomponents/dist/TextArea.js';
import '@ui5/webcomponents/dist/Label.js';
import '@ui5/webcomponents/dist/MessageStrip.js';

const props = defineProps<{ open: boolean; summary: string; error?: string; busy?: boolean; initialName?: string }>();
const emit = defineEmits<{ close: []; save: [value: { name: string; description: string }] }>();
const { t } = useI18n();
const name = ref('');
const description = ref('');
watch(() => props.open, (open) => {
  if (open) {
    name.value = props.initialName ?? '';
    description.value = '';
  }
});
</script>

<template>
  <ui5-dialog :open="open" :header-text="t('test.saveTitle')" @close="emit('close')">
    <form class="form" @submit.prevent="name.trim() && emit('save', { name: name.trim(), description: description.trim() })">
      <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">{{ error }}</ui5-message-strip>
      <div class="field">
        <ui5-label for="sv-name" required show-colon>{{ t('projectDialog.name') }}</ui5-label>
        <ui5-input id="sv-name" class="full" :value="name" required @input="name = ($event.target as HTMLInputElement).value" />
      </div>
      <div class="field">
        <ui5-label for="sv-desc" show-colon>{{ t('projectDialog.description') }}</ui5-label>
        <ui5-textarea id="sv-desc" class="full" :value="description" :rows="3" @input="description = ($event.target as HTMLTextAreaElement).value" />
      </div>
      <p class="muted">{{ summary }}</p>
    </form>
    <div slot="footer" class="dfoot">
      <ui5-button design="Emphasized" :disabled="!name.trim() || busy" @click="emit('save', { name: name.trim(), description: description.trim() })">{{ t('test.saveVariant') }}</ui5-button>
      <ui5-button @click="emit('close')">{{ t('projectDialog.cancel') }}</ui5-button>
    </div>
  </ui5-dialog>
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: 1rem; min-width: min(28rem, 80vw); }
.field { display: flex; flex-direction: column; gap: .25rem; }
.full { width: 100%; }
</style>
