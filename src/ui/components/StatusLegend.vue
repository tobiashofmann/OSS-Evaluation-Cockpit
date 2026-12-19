<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/** Explains the four statuses (what they mean for using a project, and when a project gets them) and the score. */
import { useI18n } from 'vue-i18n';
import StatusBadge from './StatusBadge.vue';

defineProps<{
  /** Optional checks that may fail for Passed. */
  optional: number;
  /** Informative checks that may fail for Passed. */
  informative: number;
  /** There are variants besides the built-in one, which can have other tolerances. */
  otherVariants: boolean;
}>();
const { t } = useI18n();
const STATUSES = ['green', 'blue', 'yellow', 'red'] as const;
</script>

<template>
  <section class="card legend-card" aria-labelledby="legend-title">
    <div class="row">
      <div class="label">
        <h3 id="legend-title">{{ t('legend.title') }}</h3>
        <span class="cell2">{{ t('legend.subtitle') }}</span>
      </div>
      <ul class="statuses">
        <li v-for="s in STATUSES" :key="s" :class="s">
          <StatusBadge :status="s" />
          <strong>{{ t(`legend.use.${s}`) }}</strong>
          <span class="cell2">{{ t(`legend.when.${s}`, { o: optional, n: informative }) }}</span>
        </li>
      </ul>
    </div>
    <p class="score"><strong>{{ t('legend.score') }}</strong> {{ t('legend.scoreText') }}<template v-if="otherVariants"> {{ t('legend.variants') }}</template></p>
  </section>
</template>

<style scoped>
.legend-card { padding: 1rem; }
.row { display: grid; gap: 1rem; }
@media (min-width: 1000px) { .row { grid-template-columns: 9.5rem 1fr; } }
/* Filled like a caption, so the statuses next to it do not look like buttons of a filter. */
.label { display: flex; flex-direction: column; gap: .25rem; padding: .75rem; border-radius: .5rem; background: var(--sapBackgroundColor); }
.label h3 { margin: 0; font-size: .875rem; font-weight: 700; }
.statuses { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12.5rem), 1fr)); gap: 1rem; }
.statuses li { display: flex; flex-direction: column; gap: .25rem; padding-inline-start: .75rem; border-inline-start: 3px solid; }
.statuses .green { border-color: var(--st-green); }
.statuses .blue { border-color: var(--st-blue); }
.statuses .yellow { border-color: var(--st-yellow); }
.statuses .red { border-color: var(--st-red); }
.score { margin: 1rem 0 0; font-size: .75rem; color: var(--sapContent_LabelColor); }
</style>
