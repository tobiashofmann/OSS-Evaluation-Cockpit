// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadProject } from '../src/ui/data';

vi.mock('../src/ui/data', () => ({ loadProject: vi.fn() }));

/** A `sessionStorage` with a stored value; `broken` makes writing fail. */
const storage = (stored: string | null, broken = false) => {
  const values = new Map<string, string>(stored === null ? [] : [['oss-eval.openTabs', stored]]);
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (broken) throw new Error('quota');
      values.set(key, value);
    },
  };
};
/** The module reads the storage when it is loaded, so each case loads it anew. */
const load = async () => {
  vi.resetModules();
  return import('../src/ui/openTabs');
};

beforeEach(() => {
  vi.mocked(loadProject).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('open project tabs', () => {
  it('restores the stored tabs and ignores unusable content', async () => {
    for (const [stored, expected] of [['[{"kind":"project","id":"a"},{"kind":"tag","id":"b"},{"kind":"x","id":"c"},{"kind":"tag"},null,3]', [{ kind: 'project', id: 'a' }, { kind: 'tag', id: 'b' }]], ['{"x":1}', []], ['not json', []], [null, []]] as const) {
      vi.stubGlobal('sessionStorage', storage(stored));
      expect((await load()).openTabs.value, String(stored)).toEqual(expected);
    }
  });
  it('opens and closes tabs, stores them and loads their names', async () => {
    const store = storage(null);
    vi.stubGlobal('sessionStorage', store);
    vi.mocked(loadProject).mockResolvedValue({ name: 'Project A' } as Awaited<ReturnType<typeof loadProject>>);
    const tabs = await load();
    tabs.openProject('a');
    tabs.openProject('a');
    expect(tabs.openProjects.value).toEqual(['a']);
    expect(store.values.get('oss-eval.openTabs')).toBe('[{"kind":"project","id":"a"}]');
    await vi.waitFor(() => expect(tabs.projectNames.a).toBe('Project A'));
    tabs.closeProject('a');
    expect(store.values.get('oss-eval.openTabs')).toBe('[]');
  });
  it('keeps project and tag tabs in the order they were opened', async () => {
    const store = storage(null);
    vi.stubGlobal('sessionStorage', store);
    vi.mocked(loadProject).mockResolvedValue({ name: 'vitejs/vite' } as Awaited<ReturnType<typeof loadProject>>);
    const tabs = await load();
    tabs.openTag('tonecheck');
    tabs.openProject('vite');
    tabs.openTag('Ops');
    tabs.openTag('tonecheck');
    expect(tabs.openTabs.value.map((x) => x.id)).toEqual(['tonecheck', 'vite', 'Ops']);
    expect(tabs.openProjects.value).toEqual(['vite']);
    tabs.closeTag('tonecheck');
    expect(JSON.parse(store.values.get('oss-eval.openTabs')!)).toEqual([{ kind: 'project', id: 'vite' }, { kind: 'tag', id: 'Ops' }]);
  });
  it('works without storage and keeps going if a name cannot be loaded', async () => {
    vi.stubGlobal('sessionStorage', storage(null, true));
    vi.mocked(loadProject).mockRejectedValue(new Error('gone'));
    const tabs = await load();
    tabs.openProject('b');
    await tabs.refreshName('b');
    expect(tabs.openProjects.value).toEqual(['b']);
    expect(tabs.projectNames.b).toBeUndefined();
  });
});
