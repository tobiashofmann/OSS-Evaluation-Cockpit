<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Tag.js';
import { improvementPlan } from '../../core/improvement';
import type { RuleInfo, RunSummary } from '../../core/results';
import type { RuleResult } from '../../core/types';
import { reasonText, ruleTask } from '../i18n';
import PrioTag from './PrioTag.vue';

const props = defineProps<{ run: RunSummary; results: RuleResult[]; rules?: Record<string, RuleInfo> }>();
const { t, locale } = useI18n();

const stages = computed(() => improvementPlan(props.run, props.rules));
/** Why the check failed, or why it could not be determined. */
const reason = (id: string): string => {
  const result = props.results.find((r) => r.id === id);
  if (result?.error) return `${t('common.notDetermined')}: ${result.error}`;
  return result?.reason ? reasonText(result.reason) : '';
};
</script>

<template>
  <section v-if="stages.length" class="card">
    <div class="card-h"><h3>{{ t('steps.title') }}</h3><p>{{ t('steps.subtitle') }}</p></div>
    <div class="card-b">
      <template v-for="(stage, i) in stages" :key="stage.target">
        <h4>{{ t(i > 0 ? 'steps.greenAfter' : `steps.${stage.target}`) }}</h4>
        <template v-for="g in stage.groups" :key="g.prio">
          <p class="need">
            <PrioTag :prio="g.prio" />
            {{ g.needed === g.rules.length ? t('steps.all', { n: g.needed }) : t('steps.some', { k: g.needed, n: g.rules.length }) }}
          </p>
          <ul>
            <li v-for="r in g.rules" :key="r.id">
              <router-link :to="`/check/${r.id}`">{{ ruleTask(r.id, locale, rules?.[r.id]?.title ?? r.id) }}</router-link>
              <ui5-tag design="Neutral" hide-state-icon>{{ t('steps.complexity', { level: t(`steps.${r.complexity ?? 'unrated'}`) }) }}</ui5-tag>
              <div v-if="reason(r.id)" class="cell2">{{ reason(r.id) }}</div>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </section>
</template>

<style scoped>
h4 { margin: .75rem 0 .5rem; font-size: .875rem; }
.need { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: .5rem 0; }
ul { margin: 0 0 .75rem; padding-inline-start: 1.25rem; }
li { margin-block: .375rem; }
li ui5-tag { margin-inline-start: .5rem; vertical-align: middle; }
</style>
