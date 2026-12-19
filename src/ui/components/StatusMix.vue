<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/** Status distribution of a group of projects: a stacked bar plus the counts as text (status is never color only). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Status } from '../../core/status';
import { STATUS_COLORS } from '../colors';

const props = defineProps<{ counts: Record<Status, number> }>();
const { t } = useI18n();

/** Worst first, as in all status lists (docs/UI-DESIGN.md §7). */
const ORDER: Status[] = ['red', 'yellow', 'blue', 'green', 'none'];
const total = computed(() => ORDER.reduce((n, s) => n + props.counts[s], 0));
const parts = computed(() => ORDER.filter((s) => props.counts[s] > 0).map((s) => ({ s, n: props.counts[s], label: `${props.counts[s]} ${t(`status.${s}`)}` })));
const text = computed(() => parts.value.map((p) => p.label).join(' · '));
</script>

<template>
  <div class="mix">
    <div class="bar" role="img" :aria-label="text">
      <span v-for="p in parts" :key="p.s" class="seg" :style="{ flexGrow: p.n, background: STATUS_COLORS[p.s] }" :title="p.label" />
    </div>
    <span class="cell2">{{ total ? text : t('common.noData') }}</span>
  </div>
</template>

<style scoped>
.mix { display: flex; flex-direction: column; gap: .25rem; }
.bar { display: flex; gap: 2px; height: .5rem; border-radius: .25rem; overflow: hidden; background: var(--sapList_BorderColor); }
.seg { flex-basis: 0; min-width: .25rem; }
</style>
