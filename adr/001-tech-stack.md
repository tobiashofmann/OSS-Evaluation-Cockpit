# ADR-001: TypeScript, Vue 3 and UI5 Web Components

- Status: accepted
- Date: 2026-11-04

## Context
The same rules run in a CI pipeline and on a local server, and a web app shows their results. Users can add their own rules. The app must look like an SAP Fiori app (Horizon theme), support dark mode and several languages, and be accessible. The first prototype was a React + htm page without a build step.

## Decision
- **TypeScript in strict mode** for all code. Rules, providers, command line, server and web app share one set of types. The rule interface and the result files are contracts between these parts, and the compiler checks both sides.
- **UI5 Web Components** for the controls. They bring the Fiori look, the Horizon themes (light and dark), keyboard and screen reader support and translated control texts, so we do not rebuild any of this. They are standard custom elements and do not tie the app to one UI framework.
- **Design tokens instead of own colors.** Styles use the `--sap*` CSS parameters of the theme. Dark mode and theme changes then work without a second set of styles.
- **Vue 3** as the UI framework. It uses custom elements such as `ui5-*` directly, without a wrapper library. Single-file components keep template, logic and style together with little boilerplate. These are the reasons against staying with React.
- **Vite and Vitest** for build and tests: both share one configuration and handle TypeScript and Vue files. The result is a static build, as GitHub Pages needs it (ADR-002).
- **Framework-free logic.** `src/core`, `src/rules` and `src/providers` know neither Vue nor the browser, so the same code runs in the web app, the CI runner and the local server, and can be tested without a UI.

## Consequences
- The UI contains no scoring rules. It shows what the logic modules calculated.
- `ui5-*` tags must be registered as custom elements in `vite.config.ts`.
- Language and theme of UI5 must be set before the first component is defined, so `src/ui/main.ts` loads the app afterwards.
- Screens follow `docs/UI-DESIGN.md`.
