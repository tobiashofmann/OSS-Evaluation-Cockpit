<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/** Tags overview (ADR-008): one card per tag with the overall status of its projects, side by side for comparison. */
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import '@ui5/webcomponents/dist/Button.js';
import '@ui5/webcomponents/dist/MessageStrip.js';
import '@ui5/webcomponents/dist/BusyIndicator.js';
import '@ui5/webcomponents-icons/dist/add.js';
import type { IndexData } from '../../core/results';
import { summarizeTags } from '../../core/tags';
import { dataVersion, loadIndex } from '../data';
import { useFlavor } from '../state';
import EmptyState from '../components/EmptyState.vue';
import PageHeader from '../components/PageHeader.vue';
import StatusBadge from '../components/StatusBadge.vue';
import StatusMix from '../components/StatusMix.vue';
import TagProjectsDialog from '../components/TagProjectsDialog.vue';

const { t } = useI18n();
const router = useRouter();
const { canWrite } = useFlavor();
const index = ref<IndexData>();
const error = ref(false);
const creating = ref(false);

async function load(): Promise<void> {
  try {
    error.value = false;
    index.value = await loadIndex();
  } catch {
    error.value = true;
  }
}
onMounted(load);
watch(dataVersion, load);

const projects = computed(() => index.value?.projects ?? []);
const tags = computed(() => summarizeTags(projects.value));
const untagged = computed(() => projects.value.filter((p) => !p.tags?.length).length);
const tagRoute = (tag: string): string => `/tag/${encodeURIComponent(tag)}`;
</script>

<template>
  <PageHeader :title="t('tags.title')" :subtitle="t('tags.subtitle')">
    <template #actions>
      <ui5-button v-if="canWrite && projects.length" design="Emphasized" icon="add" @click="creating = true">{{ t('tags.new') }}</ui5-button>
    </template>
  </PageHeader>
  <TagProjectsDialog :open="creating" :projects="projects" @close="creating = false" @saved="(tag) => router.push(tagRoute(tag))" />
  <main class="content gutter">
    <ui5-message-strip v-if="error" design="Negative" :hide-close-button="true">
      {{ t('app.loadError') }} <a href="#" @click.prevent="load">{{ t('app.retry') }}</a>
    </ui5-message-strip>
    <section v-else-if="index && !tags.length" class="card">
      <EmptyState :title="t('tags.empty')" :text="canWrite ? t('tags.emptyWrite') : t('tags.emptyText')">
        <ui5-button v-if="canWrite && projects.length" design="Emphasized" icon="add" @click="creating = true">{{ t('tags.new') }}</ui5-button>
      </EmptyState>
    </section>
    <template v-else-if="index">
      <div class="toolbar-line">
        <h2 class="h2">{{ t('tags.count', { n: tags.length }) }}</h2>
        <span v-if="untagged" class="muted">{{ t('tags.untagged', { n: untagged }) }}</span>
      </div>
      <div class="grid g3">
        <section v-for="tag in tags" :key="tag.tag" class="card tagcard">
          <div class="card-h">
            <h3><router-link :to="tagRoute(tag.tag)">{{ tag.tag }}</router-link></h3>
            <p>{{ t('tags.projectsN', { n: tag.projectIds.length }) }}<template v-if="tag.statusCounts.none"> · {{ t('tags.notTestedN', { n: tag.statusCounts.none }) }}</template></p>
          </div>
          <div class="card-b">
            <div class="l">{{ t('tags.overall') }}</div>
            <StatusBadge :status="tag.status" large />
            <StatusMix :counts="tag.statusCounts" />
          </div>
        </section>
      </div>
    </template>
    <ui5-busy-indicator v-else active size="L" />
  </main>
</template>

<style scoped>
.toolbar-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: .75rem; }
.h2 { margin: 0; font-size: 1rem; }
.tagcard .card-b { display: flex; flex-direction: column; gap: .5rem; }
.tagcard h3 { font-size: 1rem; }
.l { color: var(--sapContent_LabelColor); font-size: .75rem; }
</style>
