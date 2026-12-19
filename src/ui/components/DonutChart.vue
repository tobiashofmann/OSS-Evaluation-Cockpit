<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';

export interface Segment { key: string; label: string; value: number; color: string }
const props = defineProps<{ segments: Segment[]; center: string; label: string }>();
const R = 42;
const C = 2 * Math.PI * R;
const total = computed(() => props.segments.reduce((s, x) => s + x.value, 0));
const arcs = computed(() => {
  let offset = 0;
  return props.segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const len = (s.value / total.value) * C;
      const arc = { ...s, dash: `${len} ${C - len}`, offset: -offset };
      offset += len;
      return arc;
    });
});
</script>

<template>
  <div class="donut">
    <svg viewBox="0 0 100 100" role="img" :aria-label="label">
      <circle cx="50" cy="50" :r="R" fill="none" stroke="var(--sapList_BorderColor)" stroke-width="12" />
      <circle v-for="a in arcs" :key="a.key" cx="50" cy="50" :r="R" fill="none" :stroke="a.color" stroke-width="12"
        :stroke-dasharray="a.dash" :stroke-dashoffset="a.offset" transform="rotate(-90 50 50)">
        <title>{{ a.label }}: {{ a.value }}</title>
      </circle>
      <text x="50" y="55" text-anchor="middle" font-size="14" font-weight="300" fill="var(--sapTextColor)">{{ center }}</text>
    </svg>
    <ul class="legend">
      <li v-for="s in segments" :key="s.key"><span class="dot" :style="{ background: s.color }" />{{ s.label }}: <span class="num">{{ s.value }}</span></li>
    </ul>
  </div>
</template>

<style scoped>
.donut svg { display: block; width: 100%; max-width: 11rem; margin: 0 auto; }
</style>
