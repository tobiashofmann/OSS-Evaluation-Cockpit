<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { Status } from '../../core/status';
import { STATUS_COLORS } from '../colors';
import { timeTicks } from '../logic';
import { useWidth } from '../composables/useWidth';

export interface TimelineRun { t: number; status: Status; tip: string; to: string }
export interface TimelineRow { id: string; label: string; runs: TimelineRun[] }

const props = defineProps<{ rows: TimelineRow[]; from: number; to: number }>();
const router = useRouter();
const { t, locale } = useI18n();
const { el, width: W } = useWidth(1000);
const LEFT = 170, RIGHT = 20, ROW = 30, TOP = 8, AXIS = 26;
const height = computed(() => TOP + props.rows.length * ROW + AXIS);
const x = (time: number): number => LEFT + ((time - props.from) / Math.max(1, props.to - props.from)) * (W.value - LEFT - RIGHT);
const ticks = computed(() => {
  const { ticks: ts, format } = timeTicks(props.from, props.to);
  const fmt = new Intl.DateTimeFormat(locale.value, format === 'day' ? { month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'short', year: '2-digit', timeZone: 'UTC' });
  return ts.map((time) => ({ x: x(time), label: fmt.format(new Date(time)) }));
});
</script>

<template>
  <div ref="el">
    <svg :viewBox="`0 0 ${W} ${height}`" role="img" :aria-label="t('results.timeline')" class="tl">
      <g v-for="tk in ticks" :key="tk.x">
        <line :x1="tk.x" :x2="tk.x" :y1="TOP" :y2="height - AXIS" stroke="var(--sapList_BorderColor)" />
        <text :x="tk.x" :y="height - 8" text-anchor="middle" font-size="11" fill="var(--sapContent_LabelColor)">{{ tk.label }}</text>
      </g>
      <g v-for="(row, i) in rows" :key="row.id" :transform="`translate(0 ${TOP + i * ROW + ROW / 2})`">
        <text :x="LEFT - 10" y="4" text-anchor="end" font-size="12" fill="var(--sapTextColor)">{{ row.label.length > 24 ? `${row.label.slice(0, 23)}…` : row.label }}</text>
        <line :x1="LEFT" :x2="W - RIGHT" y1="0" y2="0" stroke="var(--sapList_BorderColor)" stroke-dasharray="2 4" />
        <line v-if="row.runs.length > 1" :x1="x(Math.min(...row.runs.map((r) => r.t)))" :x2="x(Math.max(...row.runs.map((r) => r.t)))" y1="0" y2="0" stroke="var(--sapContent_ForegroundBorderColor)" opacity=".6" />
        <circle v-for="r in row.runs" :key="r.t + r.to" :cx="x(r.t)" cy="0" r="6" :fill="STATUS_COLORS[r.status]" stroke="var(--sapTile_Background)" stroke-width="2"
          class="hit" tabindex="0" role="link" :aria-label="r.tip" @click="router.push(r.to)" @keydown.enter="router.push(r.to)">
          <title>{{ r.tip }}</title>
        </circle>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.tl { width: 100%; height: auto; display: block; }
</style>
