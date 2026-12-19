<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Tag.js';
import type { Prio } from '../../core/types';

defineProps<{ prio: Prio }>();
const { t } = useI18n();
// Tag design follows the semantic colors: critical = negative, warning = critical, information = information.
const DESIGN: Record<Prio, string> = { 0: 'Neutral', 1: 'Negative', 2: 'Critical', 3: 'Information' };
</script>

<template>
  <ui5-tag :design="DESIGN[prio]" hide-state-icon>{{ t(`prio.${prio}`) }}</ui5-tag>
</template>
