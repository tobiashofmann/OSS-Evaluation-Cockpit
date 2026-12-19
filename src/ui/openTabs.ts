// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { computed, reactive, ref } from 'vue';
import { loadProject } from './data';
import { closeTabIn, openTabIn } from './logic';
import type { OpenTab } from './logic';

const KEY = 'oss-eval.openTabs';

function restore(): OpenTab[] {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(v)) return [];
    return (v as (Partial<OpenTab> | null)[]).filter((x): x is OpenTab => (x?.kind === 'project' || x?.kind === 'tag') && typeof x.id === 'string');
  } catch {
    return [];
  }
}

/** Project and tag tabs next to the main navigation, in the order they were opened (kept for the browser session). */
export const openTabs = ref<readonly OpenTab[]>(restore());
/** Ids of the projects that are open as tabs. */
export const openProjects = computed(() => openTabs.value.filter((x) => x.kind === 'project').map((x) => x.id));
/** Display names of the open projects; the id is shown until the name is loaded. */
export const projectNames = reactive<Record<string, string>>({});

function set(tabs: readonly OpenTab[]): void {
  openTabs.value = tabs;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(tabs));
  } catch {
    /* storage unavailable: tabs just do not survive a reload */
  }
}

/**
 * Opens a project tab (if not open yet) and loads its display name.
 * @param id project id
 */
export function openProject(id: string): void {
  set(openTabIn(openTabs.value, { kind: 'project', id }));
  void refreshName(id);
}

/**
 * Closes a project tab.
 * @param id project id
 */
export function closeProject(id: string): void {
  set(closeTabIn(openTabs.value, { kind: 'project', id }));
}

/**
 * Loads (or reloads after a data change) the display name of an open project.
 * @param id project id
 */
export async function refreshName(id: string): Promise<void> {
  try {
    projectNames[id] = (await loadProject(id)).name;
  } catch {
    /* keep showing the id; the project page reports the error itself */
  }
}

/**
 * Opens a tag tab (if not open yet).
 * @param tag tag name
 */
export function openTag(tag: string): void {
  set(openTabIn(openTabs.value, { kind: 'tag', id: tag }));
}

/**
 * Closes a tag tab.
 * @param tag tag name
 */
export function closeTag(tag: string): void {
  set(closeTabIn(openTabs.value, { kind: 'tag', id: tag }));
}
