// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type DefaultTheme } from 'vitepress';

// The workflow passes the address of the repository and the path of the Pages site, so both follow the repository if
// it is renamed or copied. The fallbacks are for local builds.
const repo = `https://github.com/${process.env.GITHUB_REPOSITORY ?? 'tobiashofmann/oss-evaluation-cockpit'}`;
const base = `${(process.env.SITE_BASE ?? '/oss-evaluation-cockpit').replace(/\/$/, '')}/`;

const adrDir = fileURLToPath(new URL('../../adr/', import.meta.url));

/** One entry per file in `adr/`, named by its heading, so a new ADR appears without a change here. */
const adrs: DefaultTheme.SidebarItem[] = readdirSync(adrDir)
  .filter((file) => file.endsWith('.md'))
  .sort()
  .map((file) => ({ text: /^# ADR-(.+)$/m.exec(readFileSync(adrDir + file, 'utf8'))?.[1] ?? file, link: `/adr/${file.replace(/\.md$/, '')}` }));

/** Links that leave VitePress: the app and the reports are added by `npm run site`. `_self` bypasses its router. */
const app = (text: string): DefaultTheme.NavItemWithLink => ({ text, link: '/app/', target: '_self' });

/** The project documents exist in English only; the other sidebars link to them as well. */
function documents(labels: { guides: string; adrs: string }): DefaultTheme.SidebarItem[] {
  return [
    {
      text: labels.guides,
      items: [
        { text: 'GitHub token', link: '/docs/GITHUB-TOKEN' },
        { text: 'UI design', link: '/docs/UI-DESIGN' },
        { text: 'Test overview', link: '/docs/test-table' },
      ],
    },
    { text: labels.adrs, collapsed: true, items: adrs },
  ];
}

export default defineConfig({
  title: 'OSS Evaluation Cockpit',
  base,
  cleanUrls: true,
  // The source folder is the repository, so the ADRs in `adr/` are part of the site and relative links between the
  // documents work here as they do on GitHub. Only the pages written for the website move to the root.
  srcDir: '..',
  srcExclude: ['*.md', '{.*,_site,config,data,design,reports,scripts,src,tests}/**', 'docs/action-canvas/**'],
  rewrites: {
    'docs/index.md': 'index.md',
    'docs/quickstart.md': 'quickstart.md',
    'docs/quality-reports.md': 'quality-reports.md',
    'docs/de/:page': 'de/:page',
    'docs/pt-BR/:page': 'pt-BR/:page',
  },
  ignoreDeadLinks: 'localhostLinks',
  // Otherwise Vite loads the `vite.config.ts` of the app from the source folder.
  vite: { configFile: false },

  themeConfig: {
    socialLinks: [{ icon: 'github', link: repo }],
    search: {
      provider: 'local',
      options: {
        locales: {
          de: {
            translations: {
              button: { buttonText: 'Suchen', buttonAriaLabel: 'Suchen' },
              modal: {
                displayDetails: 'Details anzeigen',
                resetButtonTitle: 'Suche zurücksetzen',
                backButtonTitle: 'Suche schließen',
                noResultsText: 'Keine Treffer für',
                footer: { selectText: 'auswählen', navigateText: 'navigieren', closeText: 'schließen' },
              },
            },
          },
          'pt-BR': {
            translations: {
              button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
              modal: {
                displayDetails: 'Mostrar detalhes',
                resetButtonTitle: 'Limpar busca',
                backButtonTitle: 'Fechar busca',
                noResultsText: 'Nenhum resultado para',
                footer: { selectText: 'selecionar', navigateText: 'navegar', closeText: 'fechar' },
              },
            },
          },
        },
      },
    },
  },

  locales: {
    root: {
      label: 'English',
      lang: 'en-US',
      description: 'Evaluate open source projects against your own rules',
      themeConfig: {
        nav: [{ text: 'Quickstart', link: '/quickstart' }, { text: 'Quality reports', link: '/quality-reports' }, app('Open the app')],
        sidebar: [
          {
            text: 'Getting started',
            items: [
              { text: 'Overview', link: '/' },
              { text: 'Quickstart', link: '/quickstart' },
              { text: 'Quality reports', link: '/quality-reports' },
            ],
          },
          ...documents({ guides: 'Documents', adrs: 'Architecture decisions' }),
        ],
        editLink: { pattern: `${repo}/edit/main/:path`, text: 'Edit this page on GitHub' },
        footer: { message: 'Apache-2.0' },
      },
    },
    de: {
      label: 'Deutsch',
      lang: 'de-DE',
      link: '/de/',
      description: 'Open-Source-Projekte nach eigenen Regeln bewerten',
      themeConfig: {
        nav: [{ text: 'Schnellstart', link: '/de/quickstart' }, { text: 'Qualitätsberichte', link: '/de/quality-reports' }, app('App öffnen')],
        sidebar: [
          {
            text: 'Einstieg',
            items: [
              { text: 'Überblick', link: '/de/' },
              { text: 'Schnellstart', link: '/de/quickstart' },
              { text: 'Qualitätsberichte', link: '/de/quality-reports' },
            ],
          },
          ...documents({ guides: 'Dokumente (englisch)', adrs: 'Architekturentscheidungen (englisch)' }),
        ],
        editLink: { pattern: `${repo}/edit/main/:path`, text: 'Seite auf GitHub bearbeiten' },
        outline: { label: 'Auf dieser Seite' },
        docFooter: { prev: 'Zurück', next: 'Weiter' },
        darkModeSwitchLabel: 'Darstellung',
        lightModeSwitchTitle: 'Helles Design',
        darkModeSwitchTitle: 'Dunkles Design',
        sidebarMenuLabel: 'Menü',
        returnToTopLabel: 'Nach oben',
        langMenuLabel: 'Sprache wechseln',
        skipToContentLabel: 'Zum Inhalt springen',
        notFound: { title: 'Seite nicht gefunden', quote: 'Diese Seite gibt es nicht, oder nicht auf Deutsch.', linkText: 'Zur Startseite' },
        footer: { message: 'Apache-2.0' },
      },
    },
    'pt-BR': {
      label: 'Português (Brasil)',
      lang: 'pt-BR',
      link: '/pt-BR/',
      description: 'Avalie projetos de código aberto com suas próprias regras',
      themeConfig: {
        nav: [{ text: 'Início rápido', link: '/pt-BR/quickstart' }, { text: 'Relatórios de qualidade', link: '/pt-BR/quality-reports' }, app('Abrir o app')],
        sidebar: [
          {
            text: 'Primeiros passos',
            items: [
              { text: 'Visão geral', link: '/pt-BR/' },
              { text: 'Início rápido', link: '/pt-BR/quickstart' },
              { text: 'Relatórios de qualidade', link: '/pt-BR/quality-reports' },
            ],
          },
          ...documents({ guides: 'Documentos (em inglês)', adrs: 'Decisões de arquitetura (em inglês)' }),
        ],
        editLink: { pattern: `${repo}/edit/main/:path`, text: 'Editar esta página no GitHub' },
        outline: { label: 'Nesta página' },
        docFooter: { prev: 'Anterior', next: 'Próxima' },
        darkModeSwitchLabel: 'Aparência',
        lightModeSwitchTitle: 'Tema claro',
        darkModeSwitchTitle: 'Tema escuro',
        sidebarMenuLabel: 'Menu',
        returnToTopLabel: 'Voltar ao topo',
        langMenuLabel: 'Mudar idioma',
        skipToContentLabel: 'Ir para o conteúdo',
        notFound: { title: 'Página não encontrada', quote: 'Esta página não existe, ou não existe em português.', linkText: 'Ir para a página inicial' },
        footer: { message: 'Apache-2.0' },
      },
    },
  },
});
