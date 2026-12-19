<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/StepInput.js';
import type { Status } from '../../core/status';

/** `modelValue`: informative tolerance; `optional`: optional tolerance (ADR-008). */
defineProps<{ modelValue: number; optional: number; readonly?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: number]; 'update:optional': [value: number] }>();
const { t } = useI18n();

const LAMPS: Status[] = ['red', 'yellow', 'blue', 'green'];
const rules = computed(() => [
  { s: 'red' as const, key: 'failed' },
  { s: 'yellow' as const, key: 'conditional' },
  { s: 'blue' as const, key: 'notes' },
  { s: 'green' as const, key: 'passed' },
]);
/**
 * Emits a valid tolerance (whole number 0-20) of one of the two steppers.
 * @param which `info` or `optional`
 * @param e change event of the step input
 */
const onChange = (which: 'info' | 'optional', e: Event): void => {
  const v = Number((e.target as HTMLInputElement).value);
  if (!Number.isInteger(v) || v < 0 || v > 20) return;
  if (which === 'info') emit('update:modelValue', v);
  else emit('update:optional', v);
};
</script>

<template>
  <section class="grp">
    <h3>{{ t('test.scoring') }}</h3>
    <div class="grp-b scoring">
      <div class="tols">
        <div class="tol">
          <label for="tol-opt">{{ t('test.optTolerance') }}</label>
          <ui5-step-input id="tol-opt" :value="optional" :min="0" :max="20" :disabled="readonly" :accessible-name="t('test.optTolerance')" @change="onChange('optional', $event)" />
          <p class="hint">{{ optional === 0 ? t('test.optTolHintZero') : t('test.optTolHintN', { n: optional }) }}</p>
        </div>
        <div class="tol">
          <label for="tol">{{ t('test.tolerance') }}</label>
          <ui5-step-input id="tol" :value="modelValue" :min="0" :max="20" :disabled="readonly" :accessible-name="t('test.tolerance')" @change="onChange('info', $event)" />
          <p class="hint">{{ modelValue === 0 ? t('test.tolHintZero') : t('test.tolHintN', { n: modelValue }) }}</p>
        </div>
      </div>
      <ul class="legend-rules">
        <li v-for="r in rules" :key="r.s">
          <span class="lamps" aria-hidden="true"><span v-for="l in LAMPS" :key="l" class="lamp" :class="[`l-${l}`, { on: l === r.s }]" /></span>
          <span>
            <strong>{{ t(`status.${r.s}`) }}</strong>
            {{ t(`test.rule.${r.key}`, { n: modelValue, o: optional }) }}
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.scoring { display: grid; grid-template-columns: minmax(0, 18rem) 1fr; gap: 1.5rem; align-items: start; }
@media (max-width: 800px) { .scoring { grid-template-columns: 1fr; } }
.tols { display: flex; flex-direction: column; gap: 1rem; }
.tol label { display: block; color: var(--sapContent_LabelColor); margin-bottom: .375rem; }
.hint { color: var(--sapContent_LabelColor); font-size: .75rem; margin: .375rem 0 0; }
.legend-rules { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .625rem; }
.legend-rules li { display: flex; align-items: center; gap: .75rem; }
.lamps { display: inline-flex; gap: .25rem; padding: .2rem .35rem; border-radius: 1rem; background: var(--sapShell_Background); flex: none; }
.lamp { width: .625rem; height: .625rem; border-radius: 50%; background: var(--sapList_BorderColor); }
.lamp.on.l-red { background: var(--st-red); }
.lamp.on.l-yellow { background: var(--st-yellow); }
.lamp.on.l-blue { background: var(--st-blue); }
.lamp.on.l-green { background: var(--st-green); }
</style>
