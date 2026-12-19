<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
import '@ui5/webcomponents/dist/Title.js';
import '@ui5/webcomponents/dist/Breadcrumbs.js';
import '@ui5/webcomponents/dist/BreadcrumbsItem.js';
import { useRouter } from 'vue-router';

defineProps<{ title: string; subtitle?: string; crumbs?: { text: string; to: string }[] }>();
const router = useRouter();
function go(e: CustomEvent<{ item: HTMLElement }>): void {
  const to = e.detail.item.dataset.to;
  if (to) void router.push(to);
}
</script>

<template>
  <header class="ph gutter">
    <ui5-breadcrumbs v-if="crumbs?.length" @item-click="go">
      <ui5-breadcrumbs-item v-for="c in crumbs" :key="c.to" :data-to="c.to">{{ c.text }}</ui5-breadcrumbs-item>
    </ui5-breadcrumbs>
    <div class="row">
      <ui5-title level="H1" class="ttl">{{ title }}</ui5-title>
      <slot name="tags" />
      <div class="actions"><slot name="actions" /></div>
    </div>
    <p v-if="subtitle || $slots.subtitle" class="sub muted">{{ subtitle }}<slot name="subtitle" /></p>
    <div v-if="$slots.facts" class="facts"><slot name="facts" /></div>
  </header>
</template>

<style scoped>
.ph { background: var(--sapObjectHeader_Background); box-shadow: var(--sapContent_HeaderShadow); padding-block: 1rem; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
.ttl { font-size: 1.5rem; font-weight: 900; }
.actions { margin-inline-start: auto; display: flex; gap: .5rem; flex-wrap: wrap; }
.sub { margin: .25rem 0 0; }
</style>
