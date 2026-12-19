<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { timeTicks } from '../logic';
import { useWidth } from '../composables/useWidth';

export interface TrendPoint { t: number; value: number; tip: string; to: string }
export interface TrendSeries { id: string; label: string; color: string; points: TrendPoint[] }

const props = defineProps<{ series: TrendSeries[]; from: number; to: number }>();
const router = useRouter();
const { t, locale } = useI18n();
const { el, width: W } = useWidth(640);
const H = 240, L = 40, B = 26, T = 10, R = 14;
const x = (time: number): number => L + ((time - props.from) / Math.max(1, props.to - props.from)) * (W.value - L - R);
const y = (v: number): number => T + (1 - v / 100) * (H - T - B);
const ticks = computed(() => {
  const { ticks: ts, format } = timeTicks(props.from, props.to);
  const fmt = new Intl.DateTimeFormat(locale.value, format === 'day' ? { month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'short', year: '2-digit', timeZone: 'UTC' });
  return ts.map((time) => ({ x: x(time), label: fmt.format(new Date(time)) }));
});
const lines = computed(() => props.series.map((s) => ({ ...s, path: [...s.points].sort((a, b) => a.t - b.t).map((p) => `${x(p.t)},${y(p.value)}`).join(' ') })));
</script>

<template>
  <div ref="el">
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="t('results.trend')" class="mt">
      <g v-for="v in [0, 25, 50, 75, 100]" :key="v">
        <line :x1="L" :x2="W - R" :y1="y(v)" :y2="y(v)" stroke="var(--sapList_BorderColor)" />
        <text :x="L - 6" :y="y(v) + 4" text-anchor="end" font-size="11" fill="var(--sapContent_LabelColor)">{{ v }}%</text>
      </g>
      <text v-for="tk in ticks" :key="tk.x" :x="tk.x" :y="H - 8" text-anchor="middle" font-size="11" fill="var(--sapContent_LabelColor)">{{ tk.label }}</text>
      <g v-for="s in lines" :key="s.id">
        <polyline :points="s.path" fill="none" :stroke="s.color" stroke-width="1.75" />
        <circle v-for="p in s.points" :key="p.t + p.to" :cx="x(p.t)" :cy="y(p.value)" r="4" :fill="s.color" stroke="var(--sapTile_Background)" stroke-width="1.5"
          class="hit" tabindex="0" role="link" :aria-label="p.tip" @click="router.push(p.to)" @keydown.enter="router.push(p.to)">
          <title>{{ p.tip }}</title>
        </circle>
      </g>
    </svg>
    <ul class="legend">
      <li v-for="s in series" :key="s.id"><span class="dot" :style="{ background: s.color }" />{{ s.label }}</li>
    </ul>
  </div>
</template>

<style scoped>
.mt { width: 100%; height: auto; display: block; }
</style>
