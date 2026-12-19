<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Donut with a legend. With `selected` it works as a filter: a click on a segment or a legend entry emits `toggle`.
 * The legend entries are the buttons for keyboard and screen reader, so each segment has one tab stop, not two.
 */
import { computed } from 'vue';
import { donutArc } from '../logic';

export interface Segment { key: string; label: string; value: number; color: string }
const props = defineProps<{
  segments: Segment[];
  center: string;
  label: string;
  /** Keys of the selected segments (none = no filter); leave out for a chart that is not clickable. */
  selected?: readonly string[];
}>();
const emit = defineEmits<{ toggle: [key: string] }>();
const R = 42;
const total = computed(() => props.segments.reduce((s, x) => s + x.value, 0));
const arcs = computed(() => {
  let from = 0;
  return props.segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const to = from + s.value / total.value;
      const arc = { ...s, path: donutArc(from, to, R) };
      from = to;
      return arc;
    });
});
const isDimmed = (key: string): boolean => !!props.selected?.length && !props.selected.includes(key);
const toggle = (key: string): void => { if (props.selected) emit('toggle', key); };
</script>

<template>
  <div class="donut">
    <svg viewBox="0 0 100 100" role="img" :aria-label="label">
      <circle cx="50" cy="50" :r="R" fill="none" stroke="var(--sapList_BorderColor)" stroke-width="12" />
      <path v-for="a in arcs" :key="a.key" :d="a.path" fill="none" :stroke="a.color" stroke-width="12"
        :class="{ segment: selected, dimmed: isDimmed(a.key) }" @click="toggle(a.key)">
        <title>{{ a.label }}: {{ a.value }}</title>
      </path>
      <text x="50" y="55" text-anchor="middle" font-size="14" font-weight="300" fill="var(--sapTextColor)">{{ center }}</text>
    </svg>
    <ul class="legend">
      <li v-for="s in segments" :key="s.key">
        <button v-if="selected" type="button" class="entry" :class="{ dimmed: isDimmed(s.key), on: selected.includes(s.key) }"
          :aria-pressed="selected.includes(s.key)" :disabled="!s.value && !selected.includes(s.key)" @click="toggle(s.key)">
          <span class="dot" :style="{ background: s.color }" />{{ s.label }}: <span class="num">{{ s.value }}</span>
        </button>
        <template v-else><span class="dot" :style="{ background: s.color }" />{{ s.label }}: <span class="num">{{ s.value }}</span></template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.donut svg { display: block; width: 100%; max-width: 11rem; margin: 0 auto; }
.segment { cursor: pointer; }
.segment:hover { stroke-width: 15; }
path.dimmed { opacity: .3; }
.entry { all: unset; cursor: pointer; border-radius: .25rem; }
.entry:hover:not(:disabled) { text-decoration: underline; }
.entry:focus-visible { outline: 2px solid var(--sapContent_FocusColor); outline-offset: 2px; }
.entry:disabled { cursor: default; }
.entry.on { color: var(--sapTextColor); font-weight: 700; }
.entry.dimmed .dot { opacity: .3; }
</style>
