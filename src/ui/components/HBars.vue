<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useWidth } from '../composables/useWidth';

export interface Bar { key: string; label: string; value: number; color: string; to?: string; display?: string }
defineProps<{ items: Bar[]; max: number }>();
const router = useRouter();
const { t } = useI18n();
const ROW = 28;
const LABEL_SHARE = 0.43; // label column width as a share of the measured chart width
const { el, width: W } = useWidth(380);
const LABEL = computed(() => Math.round(W.value * LABEL_SHARE));
const TRACK = computed(() => Math.max(20, W.value - LABEL.value - 44));
// Roughly 5.5px per character at 11px font size; trims the label to what the measured column can fit.
const maxChars = computed(() => Math.max(4, Math.floor((LABEL.value - 8) / 5.5)));
const short = (label: string): string => (label.length > maxChars.value ? `${label.slice(0, maxChars.value - 1)}…` : label);
</script>

<template>
  <div ref="el" class="bars-wrap">
    <svg v-if="items.length" :viewBox="`0 0 ${W} ${items.length * ROW}`" role="list" class="bars">
      <g v-for="(b, i) in items" :key="b.key" :transform="`translate(0 ${i * ROW})`" role="listitem" :class="{ hit: b.to }"
        :tabindex="b.to ? 0 : undefined" @click="b.to && router.push(b.to)" @keydown.enter="b.to && router.push(b.to)">
        <title>{{ b.label }}: {{ b.display ?? b.value }}</title>
        <text :x="LABEL - 8" y="17" text-anchor="end" font-size="11" :fill="b.to ? 'var(--sapLinkColor)' : 'var(--sapContent_LabelColor)'">{{ short(b.label) }}</text>
        <rect :x="LABEL" y="8" :width="TRACK" height="10" rx="5" fill="var(--sapList_BorderColor)" opacity=".7" />
        <rect :x="LABEL" y="8" :width="Math.max(4, (TRACK * b.value) / (max || 1))" height="10" rx="5" :fill="b.color" />
        <text :x="W" y="17" text-anchor="end" font-size="11" fill="var(--sapTextColor)">{{ b.display ?? b.value }}</text>
      </g>
    </svg>
    <p v-else class="muted">{{ t('common.noData') }}</p>
  </div>
</template>

<style scoped>
.bars-wrap { width: 100%; }
.bars { width: 100%; height: auto; display: block; }
</style>
