<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/Dialog.js';
import '@ui5/webcomponents-icons/dist/information.js';
import { improvementPlan } from '../../core/improvement';
import type { RuleInfo, RunSummary } from '../../core/results';
import type { RuleResult } from '../../core/types';
import { reasonText, ruleTask } from '../i18n';
import PrioTag from './PrioTag.vue';

const props = defineProps<{ run: RunSummary; results: RuleResult[]; rules?: Record<string, RuleInfo> }>();
const { t, locale } = useI18n();

const open = ref(false);
const stages = computed(() => improvementPlan(props.run, props.rules));
/** Why the check failed, or why it could not be determined. */
const reason = (id: string): string => {
  const result = props.results.find((r) => r.id === id);
  if (result?.error) return `${t('common.notDetermined')}: ${result.error}`;
  return result?.reason ? reasonText(result.reason) : '';
};
</script>

<template>
  <template v-if="stages.length">
    <ui5-button class="info" design="Transparent" icon="information" :tooltip="t('steps.title')" :accessible-name="t('steps.title')" :accessibility-attributes.prop="{ hasPopup: 'dialog' }" @click="open = true" />
    <ui5-dialog class="steps" initial-focus="steps-close" :open="open" :header-text="t('steps.title')" @close="open = false">
      <p class="muted intro">{{ t('steps.subtitle') }}</p>
      <template v-for="(stage, i) in stages" :key="stage.target">
        <h4>{{ t(i > 0 ? 'steps.greenAfter' : `steps.${stage.target}`) }}</h4>
        <template v-for="g in stage.groups" :key="g.prio">
          <p class="need">
            <PrioTag :prio="g.prio" />
            {{ g.needed === g.total ? t('steps.all', { n: g.needed }) : t('steps.some', { k: g.needed, n: g.total }) }}
          </p>
          <dl>
            <template v-for="level in g.levels" :key="level.complexity">
              <dt>{{ t(`steps.${level.complexity ?? 'unrated'}`) }}</dt>
              <dd>
                <ul>
                  <li v-for="r in level.rules" :key="r.id">
                    <router-link :to="`/check/${r.id}`" @click="open = false">{{ ruleTask(r.id, locale, rules?.[r.id]?.title ?? r.id) }}</router-link>
                    <div v-if="reason(r.id)" class="cell2">{{ reason(r.id) }}</div>
                  </li>
                </ul>
              </dd>
            </template>
          </dl>
        </template>
      </template>
      <div slot="footer" class="dfoot">
        <ui5-button id="steps-close" @click="open = false">{{ t('job.close') }}</ui5-button>
      </div>
    </ui5-dialog>
  </template>
</template>

<style scoped>
/* Higher than the score next to it; must not push it out of line with the other facts. */
.info { margin-block: -.5rem; }
.steps { width: min(44rem, 95vw); }
.intro { margin: 0; font-size: .75rem; }
h4 { margin: .75rem 0 .5rem; font-size: .875rem; }
.need { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: .5rem 0; }
dl { display: grid; grid-template-columns: minmax(3.5rem, max-content) 1fr; gap: .75rem; margin: 0 0 1rem; }
dt { color: var(--sapContent_LabelColor); }
dd { margin: 0; min-width: 0; }
ul { margin: 0; padding: 0; list-style: none; }
li + li { margin-top: .375rem; }
</style>
