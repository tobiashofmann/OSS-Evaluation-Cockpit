// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { createRouter, createWebHashHistory } from 'vue-router';

/** Hash routing so the app works on GitHub Pages without server rewrites. */
export const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', redirect: '/projects' },
    { path: '/projects', name: 'projects', component: () => import('./pages/ProjectsPage.vue') },
    { path: '/project/:id', name: 'project', component: () => import('./pages/ProjectPage.vue'), props: true },
    { path: '/project/:id/run/:runId', name: 'run', component: () => import('./pages/RunPage.vue'), props: true },
    { path: '/test/:projectId?/:variantId?', name: 'test', component: () => import('./pages/TestProjectPage.vue'), props: true },
    { path: '/results', name: 'results', component: () => import('./pages/ResultsPage.vue') },
    { path: '/test-suite', name: 'testSuite', component: () => import('./pages/RulesPage.vue') },
    { path: '/check/:id', name: 'check', component: () => import('./pages/RulePage.vue'), props: true },
    { path: '/variants', name: 'variants', component: () => import('./pages/VariantsPage.vue') },
    { path: '/variant/:id', name: 'variant', component: () => import('./pages/VariantPage.vue'), props: true },
    { path: '/tags', name: 'tags', component: () => import('./pages/TagsPage.vue') },
    { path: '/tag/:tag', name: 'tag', component: () => import('./pages/TagPage.vue'), props: true },
  ],
});
