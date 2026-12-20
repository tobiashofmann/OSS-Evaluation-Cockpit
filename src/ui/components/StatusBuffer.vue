<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/** Small line below a green or blue status: how many more checks may fail before it drops. Empty for other statuses. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RunSummary } from '../../core/results';
import { statusBuffer } from '../../core/status';

const props = defineProps<{ run?: RunSummary }>();
const { t } = useI18n();
const buffer = computed(() => (props.run ? statusBuffer(props.run) : undefined));
</script>

<template>
  <div v-if="buffer" class="cell2" :title="t('legend.bufferText')">
    <strong v-if="buffer.tight" class="tight">{{ t('buffer.tight') }} · </strong>{{ buffer.informative === undefined ? t('buffer.optional', { o: buffer.optional }) : t('buffer.both', { o: buffer.optional, i: buffer.informative }) }}
  </div>
</template>

<style scoped>
.tight { color: var(--sapTextColor); }
</style>
