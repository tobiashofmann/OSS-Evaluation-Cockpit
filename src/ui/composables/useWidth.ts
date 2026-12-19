// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { Ref } from 'vue';

/**
 * Tracks the rendered CSS pixel width of an element via `ResizeObserver`, so an SVG `viewBox` can match the real
 * width (per `docs/UI-DESIGN.md` §9). Text in such a chart then always renders at its true font size instead of
 * being scaled up or down by the browser when the container is wider or narrower than a fixed design width.
 * @param fallback width used before the element is measured (first render, or no `ResizeObserver` support)
 * @returns `el` to attach via `ref` to the measured element, and the reactive `width`
 */
export function useWidth(fallback = 320): { el: Ref<HTMLElement | undefined>; width: Ref<number> } {
  const el = ref<HTMLElement>();
  const width = ref(fallback);
  let observer: ResizeObserver | undefined;

  onMounted(() => {
    if (!el.value || typeof ResizeObserver === 'undefined') return;
    width.value = el.value.getBoundingClientRect().width || fallback;
    observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) width.value = w;
    });
    observer.observe(el.value);
  });
  onBeforeUnmount(() => observer?.disconnect());

  return { el, width };
}
