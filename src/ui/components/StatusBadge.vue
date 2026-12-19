<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Icon.js';
import '@ui5/webcomponents-icons/dist/error.js';
import '@ui5/webcomponents-icons/dist/alert.js';
import '@ui5/webcomponents-icons/dist/information.js';
import '@ui5/webcomponents-icons/dist/sys-enter-2.js';
import '@ui5/webcomponents-icons/dist/less.js';
import type { Status } from '../../core/status';

const props = defineProps<{ status: Status; large?: boolean }>();
const { t } = useI18n();

const ICONS: Record<Status, string> = { red: 'error', yellow: 'alert', blue: 'information', green: 'sys-enter-2', none: 'less' };
const LAMPS: Status[] = ['red', 'yellow', 'blue', 'green'];
const icon = computed(() => ICONS[props.status]);
</script>

<template>
  <span class="badge" :class="[`st-${status}`, { large }]">
    <span class="lamps" aria-hidden="true">
      <span v-for="l in LAMPS" :key="l" class="lamp" :class="[`l-${l}`, { on: l === status }]" />
    </span>
    <ui5-icon :name="icon" class="icon" aria-hidden="true" />
    <span class="label">{{ t(`status.${status}`) }}</span>
  </span>
</template>

<style scoped>
.badge { display: inline-flex; align-items: center; gap: .5rem; font-weight: 700; }
.lamps { display: inline-flex; gap: .25rem; padding: .2rem .35rem; border-radius: 1rem; background: var(--sapShell_Background); }
.lamp { width: .625rem; height: .625rem; border-radius: 50%; background: var(--sapList_BorderColor); }
.large .lamp { width: .875rem; height: .875rem; }
.lamp.on.l-red { background: var(--st-red); }
.lamp.on.l-yellow { background: var(--st-yellow); }
.lamp.on.l-blue { background: var(--st-blue); }
.lamp.on.l-green { background: var(--st-green); }
.icon { width: 1rem; height: 1rem; }
.st-green { color: var(--st-green-text); }
.st-blue { color: var(--st-blue-text); }
.st-yellow { color: var(--st-yellow-text); }
.st-red { color: var(--st-red-text); }
.st-none { color: var(--st-none-text); }
</style>
