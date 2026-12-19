<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
/** The tags of a project as small chips that open the page of the tag (ADR-008). */
import { useI18n } from 'vue-i18n';

defineProps<{ tags: readonly string[] }>();
const { t } = useI18n();
</script>

<template>
  <ul class="tags" :aria-label="t('tags.label')">
    <li v-for="tag in tags" :key="tag">
      <router-link class="chip" :to="`/tag/${encodeURIComponent(tag)}`" :title="t('tags.openNamed', { tag })" @click.stop>{{ tag }}</router-link>
    </li>
  </ul>
</template>

<style scoped>
.tags { display: flex; flex-wrap: wrap; gap: .25rem; margin: .25rem 0 0; padding: 0; list-style: none; }
.chip { display: inline-block; padding: 0 .5rem; border: 1px solid var(--sapList_BorderColor); border-radius: 1rem; background: var(--sapTile_Background); color: var(--sapLinkColor); font-size: .75rem; line-height: 1.25rem; text-decoration: none; white-space: nowrap; }
.chip:hover { background: var(--sapList_Hover_Background); text-decoration: none; }
.chip:focus-visible { outline: 2px solid var(--sapContent_FocusColor); outline-offset: 1px; }
</style>
