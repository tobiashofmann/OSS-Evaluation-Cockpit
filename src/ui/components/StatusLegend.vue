<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/**
 * Explains the four statuses (what they mean for using a project, and when a project gets them) and the score. Starts as
 * one line with the names of the statuses; a click expands it, the close button goes back to the line.
 */
import { nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Icon.js';
import '@ui5/webcomponents-icons/dist/decline.js';
import '@ui5/webcomponents-icons/dist/slim-arrow-down.js';
import { RATED_STATUSES } from '../../core/status';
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

const expanded = ref(false);
const opener = ref<HTMLElement>();
const closer = ref<HTMLElement>();
/** Switches between the line and the full legend and keeps the keyboard focus on the control that switches back. */
async function show(full: boolean): Promise<void> {
  expanded.value = full;
  await nextTick();
  (full ? closer : opener).value?.focus();
}
</script>

<template>
  <button v-if="!expanded" ref="opener" type="button" class="box line" aria-expanded="false" :title="t('legend.expand')" @click="show(true)">
    <span class="row">
      <span class="label">{{ t('legend.title') }}</span>
      <span class="statuses">
        <span v-for="s in RATED_STATUSES" :key="s" class="status" :class="s"><StatusBadge class="head" :status="s" /></span>
      </span>
      <span class="toggle"><ui5-icon name="slim-arrow-down" aria-hidden="true" /></span>
    </span>
  </button>
  <section v-else class="box" aria-labelledby="legend-title">
    <div class="row">
      <h3 id="legend-title" class="label">{{ t('legend.title') }}</h3>
      <ul class="statuses">
        <li v-for="s in RATED_STATUSES" :key="s" class="status" :class="s">
          <StatusBadge class="head" :status="s" />
          <strong>{{ t(`legend.use.${s}`) }}</strong>
          <span class="cell2">{{ t(`legend.when.${s}`, { o: optional, n: informative }) }}</span>
        </li>
      </ul>
      <ui5-button ref="closer" class="toggle" design="Transparent" icon="decline" :tooltip="t('legend.collapse')" :accessible-name="t('legend.collapse')" @click="show(false)" />
    </div>
    <p class="score"><strong>{{ t('legend.score') }}</strong> {{ t('legend.scoreText') }}<template v-if="otherVariants"> {{ t('legend.variants') }}</template></p>
    <p class="score"><strong>{{ t('legend.buffer') }}</strong> {{ t('legend.bufferText') }}</p>
  </section>
</template>

<style scoped>
/* Both versions share one grid, so nothing moves when the legend is expanded or collapsed. */
.line { all: unset; display: block; cursor: pointer; }
.box { box-sizing: border-box; width: 100%; padding: .5rem 1rem; background: var(--sapTile_Background); border-radius: 1rem; box-shadow: var(--sapContent_Shadow0); }
.line:hover { background: var(--sapList_Hover_Background); }
.line:focus-visible { outline: 2px solid var(--sapContent_FocusColor); outline-offset: -2px; }
.row { display: grid; gap: .5rem 1rem; grid-template: "label toggle" auto "statuses statuses" auto / 1fr 2.25rem; }
.statuses { grid-area: statuses; list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem 1rem; }
@media (min-width: 600px) { .statuses { grid-template-columns: 1fr 1fr; } }
@media (min-width: 1000px) {
  .row { grid-template: "label statuses toggle" auto / 6rem 1fr 2.25rem; }
  /* The second status has the longest name. */
  .statuses { grid-template-columns: 1fr 1.25fr 1fr 1fr; }
}
.status { display: flex; flex-direction: column; gap: .25rem; min-width: 0; padding-inline-start: .75rem; border-inline-start: 3px solid; }
.head { min-height: 2.25rem; }
.toggle { grid-area: toggle; align-self: start; display: flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; }
/* Filled like a caption, so the statuses next to it do not look like buttons of a filter. */
.label { grid-area: label; box-sizing: border-box; min-height: 2.25rem; margin: 0; padding: 0 .75rem; line-height: 2.25rem; border-radius: .5rem; background: var(--sapBackgroundColor); font-size: .875rem; font-weight: 700; }
.green { border-color: var(--st-green); }
.blue { border-color: var(--st-blue); }
.yellow { border-color: var(--st-yellow); }
.red { border-color: var(--st-red); }
.score { margin: .75rem 0 .5rem; font-size: .75rem; color: var(--sapContent_LabelColor); }
</style>
