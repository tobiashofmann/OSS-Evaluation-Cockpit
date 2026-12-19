<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Select.js';
import '@ui5/webcomponents/dist/Option.js';
import { PROJECT_TYPES } from '../../core/projectTypes';
import type { ProjectType } from '../../core/projectTypes';

/** Required choice of the project type, with a short explanation of the chosen one. */
defineProps<{ id: string; modelValue: ProjectType | '' }>();
const emit = defineEmits<{ 'update:modelValue': [value: ProjectType | ''] }>();
const { t } = useI18n();
const onChange = (e: CustomEvent<{ selectedOption: HTMLElement }>): void => emit('update:modelValue', (e.detail.selectedOption.dataset.value ?? '') as ProjectType | '');
</script>

<template>
  <ui5-select :id="id" class="type" :accessible-name="t('projectType.label')" required @change="onChange">
    <ui5-option data-value="" :selected="modelValue === ''">{{ t('projectType.pick') }}</ui5-option>
    <ui5-option v-for="p in PROJECT_TYPES" :key="p" :data-value="p" :selected="p === modelValue">{{ t(`projectType.${p}`) }}</ui5-option>
  </ui5-select>
  <span v-if="modelValue" class="hint">{{ t(`projectType.hint.${modelValue}`) }}</span>
</template>

<style scoped>
.type { min-width: 16rem; }
.hint { font-size: .75rem; color: var(--sapContent_LabelColor); }
</style>
