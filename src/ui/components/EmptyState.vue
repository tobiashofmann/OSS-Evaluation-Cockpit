<!-- Copyright 2026 Tobias Hofmann -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
defineProps<{ title: string; text?: string }>();
</script>

<template>
  <div class="empty" role="status">
    <strong>{{ title }}</strong>
    <p v-if="text" class="muted">{{ text }}</p>
    <slot />
  </div>
</template>

<style scoped>
.empty { text-align: center; padding: 2.5rem 1rem; }
.empty p { margin: .25rem 0 1rem; }
</style>
