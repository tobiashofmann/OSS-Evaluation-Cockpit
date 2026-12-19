<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Status } from '../../core/status';
import { STATUS_COLORS } from '../colors';
import { useWidth } from '../composables/useWidth';

export interface Point { label: string; value: number; status: Status }
const props = defineProps<{ points: Point[] }>();
const emit = defineEmits<{ select: [index: number] }>();
const { t } = useI18n();
const { el, width: W } = useWidth(600);
const H = 200, L = 36, B = 24, T = 10, R = 12;
const xy = computed(() =>
  props.points.map((p, i) => ({
    ...p,
    i,
    x: L + (props.points.length === 1 ? (W.value - L - R) / 2 : (i / (props.points.length - 1)) * (W.value - L - R)),
    y: T + (1 - p.value / 100) * (H - T - B),
  })),
);
const line = computed(() => xy.value.map((p) => `${p.x},${p.y}`).join(' '));
const area = computed(() => (xy.value.length ? `${L},${H - B} ${line.value} ${xy.value[xy.value.length - 1]!.x},${H - B}` : ''));
</script>

<template>
  <div ref="el" class="trend-wrap">
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="t('project.trend')" class="trend">
      <g v-for="v in [0, 25, 50, 75, 100]" :key="v">
        <line :x1="L" :x2="W - R" :y1="T + (1 - v / 100) * (H - T - B)" :y2="T + (1 - v / 100) * (H - T - B)" stroke="var(--sapList_BorderColor)" />
        <text :x="L - 6" :y="T + (1 - v / 100) * (H - T - B) + 4" text-anchor="end" font-size="11" fill="var(--sapContent_LabelColor)">{{ v }}%</text>
      </g>
      <polygon :points="area" fill="var(--sapSelectedColor)" opacity=".1" />
      <polyline :points="line" fill="none" stroke="var(--sapSelectedColor)" stroke-width="2" />
      <circle v-for="p in xy" :key="p.i" :cx="p.x" :cy="p.y" :r="p.i === xy.length - 1 ? 6 : 4.5" :fill="STATUS_COLORS[p.status]"
        stroke="var(--sapTile_Background)" stroke-width="2" class="hit" tabindex="0" role="button" :aria-label="`${p.label}: ${p.value}%`"
        @click="emit('select', p.i)" @keydown.enter="emit('select', p.i)">
        <title>{{ p.label }} · {{ t(`status.${p.status}`) }} · {{ p.value }}%</title>
      </circle>
    </svg>
  </div>
</template>

<style scoped>
.trend-wrap { width: 100%; }
.trend { width: 100%; height: auto; display: block; }
</style>
