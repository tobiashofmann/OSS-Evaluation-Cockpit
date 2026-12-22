# OSS Evaluation Cockpit – UI Design Specification

This file is the reference for building or extending screens of the OSS Evaluation Cockpit.
Follow it whenever you add a screen, component or chart, so new work matches what exists.
The rules here take precedence over generic UI defaults.

---

## 1. Tech stack (UI)

| Layer | Choice | Notes |
| --- | --- | --- |
| UI library | **Vue 3** (Composition API, `<script setup lang="ts">`) | Single-file components, TypeScript strict. See ADR-001. |
| Controls | **UI5 Web Components** (`@ui5/webcomponents`, `-fiori`, `-icons`) | Import each component and icon where it is used. `ui5-*` tags are registered as custom elements in `vite.config.ts`. Use the native `slot` attribute to place children. |
| Theme | **SAP Fiori Horizon** (`sap_horizon`, `sap_horizon_dark`) | Set through UI5 theming; the `--sap*` CSS parameters are available on `:root` in both themes. |
| Styling | Scoped component CSS and `src/ui/styles.css` | Colors only from `--sap*` tokens or the `--st-*` status aliases. No hard-coded hex values. |
| Typeface | SAP 72 | Delivered by the UI5 theme assets. |
| Charts | **Hand-written SVG** components (`DonutChart`, `HBars`, `TrendChart`) | No chart library. Marks have `<title>` tooltips and are keyboard focusable. |
| Routing | **vue-router**, hash history | `#/projects`, `#/project/<id>`, `#/project/<id>/run/<n>`, `#/rules`, `#/rule/<id>`, `#/tags`, `#/tag/<tag>`. Works on GitHub Pages without rewrites. |
| Data | Static JSON in `data/`, loaded with `fetch` (`src/ui/data.ts`) | Read-only. Written by the evaluation CLI (ADR-002, ADR-009). |
| i18n | **vue-i18n**, English as source and fallback | All visible text comes from `src/ui/i18n`. English, German and Brazilian Portuguese. |
| Domain logic | `src/core`, `src/rules`, `src/providers` | Framework-free. The UI contains no scoring rules; it renders `status` and `counts` from the result files. |

---

## 2. Design principles

1. **SAP Fiori first.** The app should feel like an SAP Fiori app: calm, light and data-dense, using the floorplans **List Report** (lists), **Object Page** (details) and **Overview/Analytical cards** (dashboard).
2. **Status is visible at a glance.** Every project and run shows its status in three ways at once: a traffic light, a colored icon and a text label. Never rely on color alone.
3. **Summary before detail.** Pages open with header facts, KPIs or charts, then the tables.
4. **Everything is navigable.** Rows, chart dots, bars and check names link to their detail pages. Histories always offer previous/next navigation.
5. **Semantic color is only for status.** Green, blue, yellow (critical/orange) and red are reserved for evaluation results and check types. The brand blue is for actions, links and selection.
6. **Honest data.** Demo data (`sample: true` in `data/index.json`) is always labeled with a message strip. Do not present demo values as real.

---

## 3. Design tokens

All colors are official `--sap*` parameters. Use them directly; never hard-code hex values in components.

### 3.1 Core colors (light / dark)

| Role | Token | Light | Dark |
| --- | --- | --- | --- |
| Page background | `--sapBackgroundColor` | `#f5f6f7` | `#12171c` |
| Shell / header bar | `--sapShell_Background` | `#eff1f2` | `#12171c` |
| Card / tile surface | `--sapTile_Background` | `#fff` | `#1d232a` |
| Group surface | `--sapGroup_ContentBackground` | white | dark |
| Object header | `--sapObjectHeader_Background` | white | dark |
| Body text | `--sapTextColor` | `#131e29` | `#f5f6f7` |
| Labels / secondary text | `--sapContent_LabelColor` | `#556b82` | `#8396a8` |
| Brand / emphasized button | `--sapBrandColor`, `--sapButton_Emphasized_Background` | `#0070f2` | `#0070f2` |
| Selected / active tab | `--sapSelectedColor` | `#0064d9` | `#4db1ff` |
| Links | `--sapLinkColor` | `#0064d9` | light blue |
| Hairline borders | `--sapList_BorderColor` | `#e5e5e5` | `#2e3742` |
| Selected row | `--sapList_SelectionBackgroundColor` | `#ebf8ff` | `#1d2d3e` |
| Focus ring | `--sapContent_FocusColor` | `#0032a5` | `#9ad3ff` |

### 3.2 Evaluation status colors (app aliases)

Defined on `:root` in `src/ui/styles.css`:

| Status | Alias | Source token | Light | Dark | Text token |
| --- | --- | --- | --- | --- | --- |
| Passed (green) | `--st-green` | `--sapPositiveColor` | `#256f3a` | `#97dd40` | `--sapPositiveTextColor` |
| Passed with Notes (blue) | `--st-blue` | `--sapInformationColor` | `#0070f2` | `#4db1ff` | `--sapInformativeTextColor` |
| Conditional (yellow) | `--st-yellow` | `--sapCriticalColor` | `#e76500` | `#ffdf72` | `--sapCriticalTextColor` |
| Failed (red) | `--st-red` | `--sapNegativeColor` | `#aa0808` | `#fa6161` | `--sapNegativeTextColor` |
| Not Tested | `--st-none` | `--sapNeutralColor` | `#788fa6` | `#a9b4be` | `--sapNeutralTextColor` |

"Yellow" uses the SAP *critical* color, which renders orange in the light theme. This is intentional and follows Fiori.

### 3.3 Check type colors

| Type | Tag class | Background / text / border tokens |
| --- | --- | --- |
| Mandatory | `.tag.mandatory` | `--sapErrorBackground` / `--sapNegativeTextColor` / `--sapErrorBorderColor` |
| Optional | `.tag.optional` | `--sapWarningBackground` / `--sapCriticalTextColor` / `--sapWarningBorderColor` |
| Informative | `.tag.informative` | `--sapInformationBackground` / `--sapInformativeTextColor` / `--sapInformationBorderColor` |

### 3.4 Chart series colors

Use `--sapChart_OrderedColor_1` … `_12`, in that order, for series that are not statuses (e.g. one line per project). For status-encoded marks, use the `--st-*` aliases.

### 3.5 Typography

| Use | Font | Size | Weight |
| --- | --- | --- | --- |
| Base UI text | 72 | `.875rem` (14px) | 400 |
| Small / meta | 72 | `.75rem` | 400 |
| Object page title (`.ph-title`) | 72 | `1.5rem` | 900 (Black) |
| Group title (`.grp > h3`, table toolbar) | 72 | `1rem` | 700 |
| Card title (`.card-h h3`) | 72 | `.875rem` | 700 |
| KPI value (`.kpi .v`) | 72 | `2.25rem` | 300 (Light) |
| Header fact value (`.v-big`) | 72 | `1.25rem` | 700 |
| Buttons, tabs, segmented buttons | 72 Semibold Duplex (`--font-sd`) | inherit | 600 |
| Technical values, README | 72 Mono (`--font-mono`) | `.8125rem` | 400 |

Numbers in tables and KPIs use `font-variant-numeric: tabular-nums` (class `.num`). No uppercase labels and no letter-spacing tricks.

### 3.6 Spacing, radius, elevation

- **Spacing scale:** `.25rem`, `.5rem`, `.75rem`, `1rem`, `1.25rem` (gap between page sections), `2rem` (desktop page gutter). Layout uses flex/grid with `gap`, not margins.
- **Page gutter (`.gutter`):** `max(16px, safe-area)` on phones and `max(2rem, safe-area)` from 900px.
- **Radii:** fields `.25rem`; buttons and message strips `.5rem`; groups, tables and dialogs `.75rem`; cards and KPI tiles `1rem`; chips and lamps fully rounded.
- **Elevation:** cards, groups and tables use `--sapContent_Shadow0`; the floating footer uses `--sapContent_Shadow1`; toasts use `--sapContent_Shadow2`; dialogs use `--sapContent_Shadow3`; the shell and page header use `--sapContent_HeaderShadow`.
- **Control height:** `2.25rem` (cozy). Small buttons and inputs: `1.625rem`–`1.75rem`.

### 3.7 Theming

- UI5 applies the theme parameters (`--sap*`) for `sap_horizon` and `sap_horizon_dark`. The theme is user selectable: System (default, follows `prefers-color-scheme`), Light, Dark. The choice is stored in `localStorage`.
- Every new color must be a `--sap*` token (or a `--st-*` alias of one), so it works in both themes.

---

## 4. Application shell and navigation

The reference for every screen is the mock set in `design/` (`MOCK.md`, screenshots in `screen-mocks.html`, IDs A1-H5).

```
┌───────────────────────────────────────────────────────────────┐
│ [■] OSS Evaluation  Open Source Intake   (Local server) [lang][theme] │  shell
│ Projects | Results | Test Suite | Variants | Tags | [project and tag tabs] │  nav tabs with icons, 3px underline on the active one; a newly opened tab goes to the end
├───────────────────────────────────────────────────────────────┤
│ [job strip: running / finished] [demo data strip]               │
│ PAGE HEADER: breadcrumbs / title + tags / actions / facts       │
├───────────────────────────────────────────────────────────────┤
│ CONTENT: cards, groups, tables; gap 1.25rem                     │
│                                       [floating footer]         │
└───────────────────────────────────────────────────────────────┘
```

The chip next to the preferences shows the flavor: **Local server** (write access) or **Read-only** (GitHub Pages). Write actions are hidden in the read-only flavor.

| Route | Screen | Tab | Write only |
| --- | --- | --- | --- |
| `/projects` | Projects list (A) | Projects | Add Project, Import package.json, Test Project, row Test |
| `/project/<id>` | Project (B) | Projects | Test, Edit, Delete |
| `/project/<id>/run/<runId>` | Test Run; `latest` is an alias for the newest run (E) | Projects | Run Again, Save as Variant, Delete Run |
| `/test/<projectId?>/<variantId?>` | Test Project (C) | Projects | whole screen |
| `/results` | Results dashboard (D) | Results | |
| `/test-suite`, `/check/<id>` | Test Suite and Check (F) | Test Suite | |
| `/variants`, `/variant/<id>`, `/variant/new` | Variants list and editor (G) | Variants | editing, Run for Linked Projects |
| `/tags`, `/tag/<tag>` | Tags overview and tag page (T, ADR-008) | Tags; an opened tag gets its own closable tab, like a project | New Tag, Add Projects, Test All, remove a project, Delete Tag |

Breadcrumbs link back to the list. A skip link jumps to the content. On route change the page scrolls to the top and the content gets focus.

---

## 5. Page anatomy (shared)

**Page header (`PageHead`):**
1. Optional breadcrumbs.
2. Title row: title (`.ph-title`), then tags (host, type, "Latest"), then actions aligned right (`.ph-actions`).
3. Subtitle (`.ph-sub`): one sentence of description, or the URL.
4. Optional facts row (`.facts`): pairs of label and value, wrapping, with `gap: 1.5rem 3rem`.

**Action rules:**
- At most **one Emphasized button** (`.btn.em`) per area. It is the primary action: "Test", "Run Test", "Run Again", "Add Project", "Save".
- Secondary actions use the default `.btn`. Toolbar and icon-only actions use the transparent style `.btn.tr` with a `title` attribute.
- Destructive actions (Delete) are transparent icon buttons and always open a confirmation dialog.
- Editing pages show a sticky **floating footer** (`.footer`) with the info text on the left and Save/Discard on the right, but only while there are unsaved changes.
- The buttons of a dialog sit in its footer slot with `.dfoot`, which keeps .75rem above and below them. `.footer`, `.dfoot` and `.spacer` are defined once in `src/ui/styles.css`.

**Content:** a vertical stack with `gap: 1.25rem`. Use responsive grids:
- `.grid.g3`: card columns with a minimum width of 18rem (dashboard cards).
- `.grid.g2`: two columns with a minimum width of 24rem (detail sections).
- `.kpis`: KPI tiles with a minimum width of 10.5rem.
- `.form`: label/value fields with a minimum width of 15rem.

---

## 6. Component catalog

| Component | Purpose | Built from |
| --- | --- | --- |
| `PageHeader` | Breadcrumbs, title, tags, actions, subtitle and facts | `ui5-title`, `ui5-breadcrumbs` |
| `StatusBadge` | 4-lamp traffic light + icon + label (status is never shown by color alone) | `ui5-icon` |
| `StatusLegend` | Starts as one line (caption and status names); a click expands it, a close button collapses it. The statuses themselves are not clickable, a filled caption box marks them as a legend. Expanded: what each status means for using a project, when a project gets it (with the tolerances of the built-in variant) and how the score is computed | `StatusBadge` |
| `StatusBuffer` | Small neutral line below a green or blue status: how many more optional and informative checks may fail, marked as Tight if one more is enough | |
| `PrioTag` | Type chip: Mandatory, Optional, Informative, Not Scored | `ui5-tag` |
| `RunResults` | Results table grouped by type with condition and "Since Previous Run" | `ui5-table` |
| `NextSteps` | What a Conditional or Failed project has to do for Passed with Notes and Passed: per target and check type, the tasks grouped by complexity (plain text in front, easiest first) with the reason of the result; an info button after the score opens them in a dialog; no button for other statuses | `ui5-button`, `ui5-dialog` |
| `CheckEditor` | Check table with checkbox, editable parameters, "Adjusted" tag, type filter, bulk actions; read-only mode | `ui5-table`, `ui5-checkbox`, `ui5-input` |
| `ScoringEditor` | Optional and informative tolerance steppers with the four status rules | `ui5-step-input` |
| `ProjectDialog`, `SaveVariantDialog` | Add/Edit project, Save as Variant | `ui5-dialog` |
| `ProjectCards` | The three overview cards of a set of projects: status donut that filters by one or more statuses (also the other cards and the table, with Reset Filter), score by project (10 at a time; select Latest, Top, Average or Worst, starting with the latest), most frequent failures (without Not Scored rules); Projects page and tag page | `DonutChart`, `HBars` |
| `ImportDialog` | Wizard in a dialog (`ui5-wizard`, `content-layout="SingleStep"`, Back/Next/Import in the footer) that imports the dependencies of a package.json (ADR-007) | `ui5-wizard`, `ui5-file-uploader`, `ui5-table`, `ui5-checkbox`, `ui5-radio-button`, `ui5-panel` |
| `ProjectFilterDialog` | Selects projects in a table with checkboxes and a search; keeps the filter on the page one line high | `ui5-dialog`, `ui5-table` with `ui5-table-selection-multi` |
| `TagLinks`, `StatusMix`, `TagProjectsDialog` | Tags as linked chips; status distribution as a stacked bar plus text; add a tag to several projects | SVG-free spans, `ui5-dialog`, `ui5-checkbox` |
| `DonutChart`, `HBars`, `TrendChart`, `MultiTrend`, `RunTimeline` | Status donut, bars with track, score trend of one or many projects, swimlane of runs | SVG |
| `EmptyState` | Title and one sentence, optional action | |
| Job strip, toasts, floating footer | Evaluation progress and result, confirmations, page actions | `ui5-message-strip`, custom |

**Table conventions:** primary column with a bold link plus a secondary line in the label color (`.cell2`); numbers use `.num`; rows are `interactive` and navigate (give the row a `data-to` route and bind `useRowNavigation()` as `@row-click` of the `ui5-table`; UI5 fires the event on the table, not on the row); a long description wraps under its title. Failed checks per type are written "M / O / I".

---

## 7. Status model (UI semantics)

The status is computed by `computeStatus()` in `src/core/status.ts` and stored in the result files. The UI only renders it.

| Status key | Label | Rule | Lamp | Icon |
| --- | --- | --- | --- | --- |
| `green` | **Passed** | All critical rules passed, the others within their tolerances (ADR-008) | 1st lamp | `sys-enter-2` |
| `blue` | **Passed with Notes** | Warning rules within the optional tolerance, more information rules (priority 3) failed than the informative tolerance allows | 2nd | `information` |
| `yellow` | **Conditional** | All critical rules passed, more warning rules (priority 2) failed than the optional tolerance allows | 3rd | `alert` |
| `red` | **Failed** | A critical rule (priority 1) failed | 4th | `error` |
| `none` | **Not Evaluated** | No rated result, or the project could not be read | none lit | `less` |

- A result may carry a reason (ADR-003). It is shown below the result in muted small text, in the place of the error message of a result that could not be determined.
- Priority 0 rules have the type **Not Scored**: they are shown but never change the status. Most of them also have a precondition (admin rights or a licence tier) and are skipped without it. The type is not called "Conditional", because that is a project status.
- A result that could not be determined counts as failed and shows the reason ("Not determinable").
- **Score %:** how much of what Passed needs is met (`computeScore()`): per type, the checks evaluated minus the tolerance are needed. Failures within the tolerance cost nothing, priority 0 rules do not count, and the value is rounded down, so 100% and Passed are the same thing. A failed project can still have a high score; the status decides.
- **Buffer:** how many more checks may fail before a green or blue status drops (`statusBuffer()`), with the tolerances of the run. Optional and informative are separate numbers, because they lead to different statuses: an optional failure too many gives Conditional even from Passed. Blue shows only the optional buffer. 0 is marked as Tight, in neutral colors, because the status itself has not changed.
- **Order of the statuses:** from best to worst, everywhere (lamps, legend, lists, charts, sorting): Passed, Passed with Notes, Conditional, Failed, Not Evaluated (`STATUS_ORDER`).

---

## 8. Screens

Each screen follows its mock. Left out on purpose because the data is not collected: license column, last scan, scan action and history, README, repository facts (stars, language, ...), "Measured" column, "Run By", scan time.

- **A Projects:** legend of the statuses and the score (`StatusLegend`, collapsed to one line at first), three cards (status donut, score bars with track for 10 selected projects, most frequent failures of scored rules colored by type), table with search, project type filter and status filter (Project, Project Type, Status with its buffer, Score, Last Test with variant, Test button). Add Project dialog with a required project type (explained below the field), live URL recognition ("GitHub · owner/repository") and readable errors (invalid URL, unsupported host, missing owner, duplicate naming the existing project, custom host). Empty state with Add Project.
- **B Project:** facts (Status with its buffer, Score with an info button that opens the **Next Steps** dialog, only for Conditional and Failed, Last Test link with variant, Test Runs), Repository group (with Project Type), a neutral header tag for the type, **Notes** (Markdown, saved as `data/notes/<id>.md`; editable with the local server, rendered with a safe renderer in both flavors), score trend and test history (variant, status, score, failed M / O / I), Linked Variants with Test with Variant, busy strip while a job runs, Edit dialog (URL is read-only) and Delete confirmation naming the number of test runs.
- **C Test Project:** project (select, or enter URL with a required project type); checks that do not apply to the type are dimmed, explained and not counted; variant select with counts and state (Unchanged / Modified, runs as ad hoc selection), check table with parameters, Scoring with tolerance, floating footer (n checks selected, Update Variant, Save as Variant, Run Test; spinner while running), toast and redirect to the run.
- **D Results:** period (30 Days, 90 Days, 12 Months, All, Custom dates), variant select, project filter (a button that names the selection and opens `ProjectFilterDialog`), KPI tiles (Test Runs, Projects Tested, Pass Rate, Average Score, Failed Runs), run history swimlane, score trend, status donut, most failed checks (without Not Scored rules), runs table (up to 200), empty states.
- **E Test Run:** facts (Status, Score with delta in points, Variant, Optional Tolerance, Informative Tolerance), status message, KPI per type, results with condition and change, Previous/Next Run, Run Again, Delete Run (confirmation), Save as Variant for ad hoc runs (the run is relabeled). Only the files of this run and the previous run are loaded.
- **F Test Suite and Check:** tabs All and one per project type with the number of checks (`ui5-tabcontainer`, Inline; the tab filters the page), below them in the tab panel the number of checks per type with its type chip and effect on the status (number in front, for the selected tab), search (rule number, name, description, thresholds) and type filter, check table (with the Project Types of each check); check detail with the rule id (`rule5`) next to the title, Project Types, What Is Checked, Effect on the Project Status, configuration and latest results.
- **I Import package.json (ADR-007, no mock):** four wizard steps.
  1. File: a large drop zone (drop or choose the file) is the central element; once read, it shows the package name and the counts per dependency type. "Paste Content Instead" reveals a text field.
  2. Dependencies: a sentence that explains how many packages become how many projects (step 1 counts packages, this step counts projects), one checkbox per dependency type (indeterminate when partly selected) with its project type, Select All and Select None, a table with one row per repository (packages below the name, dependency type, project type per row, New or "already added; only the tags are added"), and a collapsed panel "Not Importable (n)" with reasons. Only `dependencies` are preselected.
  3. Tag: Yes or No; one name field, prefilled with a suggestion from the package name. Overwriting it makes a new tag; the hint below says whether the name is the suggestion, new or already existing. Existing tags can be added as checkboxes.
  4. Review: counts and tags, then Import (n).

  After the import, a toast gives the counts and the page of the first tag opens.
- **T Tags (ADR-008, no mock):** overview with one card per tag (link, project count, not-tested count, overall status as `StatusBadge`, `StatusMix`), count of untagged projects, New Tag (dialog with name and project selection), empty state. Tag page: breadcrumb Tags, facts (Overall Status, Projects, Status Distribution, Last Test), information strip for not-tested projects, `ProjectCards`, project table with a remove button per row; Add Projects, Test All and Delete Tag (confirmation naming the number of projects). The overall status is the worst status of the tested projects. Projects page: tag filter and tag chips under the project name; with a tag selected, its overall status and a link to its page sit above the table. Project page: tag chips in the header and in the Repository group; tags are edited in the project dialog (`ui5-multi-input` with suggestions).
- **G Variants:** list (built-in first, counts, tolerance, linked projects, last run, Run for Linked Projects), editor (General, checks, scoring, linked projects with link/unlink, unsaved-changes footer, Duplicate, Delete), new variant, global strips for a running batch and its summary with Show Results.

---

## 9. Charts: rules

- Use SVG with an explicit `viewBox` that matches the measured width. Reserve padding for labels (left 36–150px, bottom about 24px).
- Gridlines use `--sapList_BorderColor`. Axis text uses `--sapContent_LabelColor` at 11px. Never put literal colors in charts.
- Dots are 3–7px in radius with a 1.5–2px stroke in the surface color, so they separate from lines. The last point of a trend is slightly larger.
- Every mark that has a value has a `<title>` tooltip: project · date · status · score.
- Clickable marks use the `.hit` class (pointer cursor, hover outline), have `tabIndex=0`, and handle Enter. Exception: in a donut used as a filter, the legend entries are the buttons (`aria-pressed`), so each segment has one tab stop.
- Time axes pick tick steps automatically: 7 days, 14 days, monthly or quarterly (`timeTicks`).
- Empty charts show a muted sentence: "No runs in this period."

---

## 10. Copy and content rules (Fiori)

- **Title Case** for titles, buttons, tabs, column headers and field labels ("Run for Linked Projects", "Last Scan").
- **Sentence case** for messages, descriptions, placeholders and toasts ("Scan of SAP/openui5 completed.").
- Field labels end with a colon in forms and facts. Required fields carry a red `*`.
- Show counts in parentheses: "Projects (9)", "Check Results (20)".
- Dates use the format `Oct 14, 2026`; date-times `Oct 14, 2026, 10:32`. Numbers use en-US grouping.
- Use the status vocabulary exactly: Passed, Passed with Notes, Conditional, Failed, Not Tested.
- Confirmation buttons repeat the verb (Delete / Cancel, not OK / Yes).
- Errors say what went wrong and how to fix it ("Enter a GitHub or GitLab repository URL, for example https://github.com/SAP/openui5.").
- No emoji, no exclamation marks, no "I/we".

---

## 11. Responsive behavior

- Breakpoints:
  - ≤600px: header actions wrap to full width, the brand subtitle and `.hide-s` columns are hidden.
  - ≥900px: the page gutter grows to 2rem.
- Grids collapse to one column through `minmax(min(100%, X), 1fr)`.
- The page body never scrolls horizontally; only tables (`.tbl-wrap`) and charts scroll or scale inside their containers.
- Give flex/grid children that hold text `min-width: 0`.
- Respect safe-area insets: shell `top`, footer `bottom`, side gutters.

---

## 12. Accessibility

- Show a visible focus ring everywhere: 2px `--sapContent_FocusColor`, inset.
- Every input has an accessible name (`accessible-name` on UI5 inputs and selects). Icon-only buttons have a tooltip and an accessible name.
- Status is never color-only: always icon + text, and the lamps have `role="img"` with an aria-label.
- Segmented buttons and chips use `aria-pressed`. The active nav tab uses `aria-current="page"`. Dialogs use `role="dialog"` and `aria-modal`, and close on Esc.
- Spinners stop under `prefers-reduced-motion`.
- Text contrast must be at least 4.5:1 in both themes; use the `*TextColor` tokens for colored text, not the base status colors.

---

## 13. How to add or enhance a screen (checklist for Claude)

1. **Route:** add it in `src/ui/router.ts` (lazy-loaded page component) and map it to a tab in `App.vue` if needed.
2. **Layout:** `PageHeader`, then `<main class="content gutter">`, then cards, groups and tables from §6. Do not add a new visual pattern if an existing one fits.
3. **Styling:** reuse existing classes. A new class must use `--sap*` tokens or the `--st-*` aliases only, and must work in dark mode.
4. **Data:** read through `src/ui/data.ts`. Business rules (status, counts) live in `src/core`, not in components.
5. **Status:** render with `StatusBadge`. Do not invent new status colors.
6. **States:** design loading (`ui5-busy-indicator`), empty (`EmptyState`), and error (`ui5-message-strip` design Negative with a retry).
7. **Navigation:** make rows and marks clickable; add breadcrumbs; add previous/next where there is a sequence.
8. **Copy:** follow §10 and add every text to all locale files (`src/ui/i18n`).
9. **Verify:** run `npm run dev` (use `npm run sample-data` without tokens), check light and dark themes at 400px and 1280px wide with no horizontal page scroll, and run `npm run lint`.
