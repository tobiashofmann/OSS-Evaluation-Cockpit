// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Readable HTML report of a CycloneDX SBOM for the website: a license summary with OSI status and category, a banner
 * for licenses that need attention, and a component list with a filter. The page is self-contained.
 */
import spdxLicenses from 'spdx-license-list';

/** One entry of `licenses` in CycloneDX. */
export interface LicenseEntry {
  expression?: string;
  license?: { id?: string; name?: string };
}

/** The parts of a CycloneDX component that the report shows. */
export interface ReportComponent {
  name: string;
  group?: string;
  version?: string;
  licenses?: LicenseEntry[];
  externalReferences?: { type: string; url: string }[];
}

/** The parts of a CycloneDX document that the report shows. */
export interface ReportSbom {
  metadata?: { component?: { name?: string; version?: string } };
  components?: ReportComponent[];
}

/** How strongly a license binds software that uses the package. */
export type LicenseCategory = 'Permissive' | 'Weak copyleft' | 'Copyleft' | 'Unknown';

/** Assessment of one license label. */
export interface LicenseClass {
  /** `null`: the license is not in the SPDX list. */
  osiApproved: boolean | null;
  category: LicenseCategory;
  /** Needs a look: not approved by the OSI, or strong copyleft. Permissive Creative Commons licenses and {@link ACCEPTED} are fine. */
  flagged: boolean;
}

/** From the least to the most restrictive. */
const ORDER: readonly LicenseCategory[] = ['Permissive', 'Weak copyleft', 'Copyleft', 'Unknown'];
const PERMISSIVE = new Set(['MIT', 'MIT-0', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'Zlib', 'Unlicense', 'BlueOak-1.0.0', 'Python-2.0', 'PSF-2.0', 'WTFPL', 'BSL-1.0', 'Artistic-2.0']);

/**
 * Permissive licenses that are accepted although the OSI list does not contain them. PSF-2.0 is the license of Python;
 * the OSI approved it only as part of the license stack Python-2.0.
 */
const ACCEPTED = new Set(['PSF-2.0']);

/** Category of one SPDX id. There is no machine-readable source for it, so unlisted ids are "Unknown". */
function categoryOf(id: string): LicenseCategory {
  if (PERMISSIVE.has(id) || /^CC(0|-BY)-\d/.test(id)) return 'Permissive';
  if (/^(LGPL|MPL|EPL|CDDL)-/.test(id)) return 'Weak copyleft';
  if (/^A?GPL-/.test(id)) return 'Copyleft';
  return 'Unknown';
}

/** Assessment of one SPDX id. */
function classifyId(id: string): LicenseClass {
  const osiApproved = Object.hasOwn(spdxLicenses, id) ? spdxLicenses[id]!.osiApproved : null;
  const category = categoryOf(id);
  const accepted = ACCEPTED.has(id) || (/^CC/.test(id) && category === 'Permissive');
  return { osiApproved, category, flagged: !accepted && (osiApproved !== true || category === 'Copyleft') };
}

/**
 * Assesses a license label. For "A OR B" the user may choose, so the best alternative counts; for "A AND B" all
 * apply, so the worst counts. Mixed or nested expressions are treated as unknown.
 * @param label SPDX id or expression
 */
export function classifyLicense(label: string): LicenseClass {
  const text = label.replace(/^\((.*)\)$/, '$1');
  const or = text.includes(' OR ');
  const and = text.includes(' AND ');
  if (!or && !and) return classifyId(text);
  if ((or && and) || /[()]/.test(text)) return { osiApproved: null, category: 'Unknown', flagged: true };
  const sorted = text
    .split(or ? ' OR ' : ' AND ')
    .map((id) => classifyId(id.trim()))
    .sort((a, b) => Number(a.flagged) - Number(b.flagged) || ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
  return sorted[or ? 0 : sorted.length - 1]!;
}

/** The distinct license labels of a component. */
function labelsOf(component: ReportComponent): string[] {
  const labels = (component.licenses ?? []).map((l) => l.expression ?? l.license?.id ?? l.license?.name ?? 'Unknown');
  return labels.length === 0 ? ['Unknown'] : [...new Set(labels)];
}

/** Escapes text for HTML content and attributes; the SBOM holds text of third-party packages. */
function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Name as npm shows it, with the scope. */
const fullName = (c: ReportComponent): string => (c.group ? `${c.group}/${c.name}` : c.name);

/** Name of a component, linked to its repository or homepage if that is a web address. */
function nameCell(c: ReportComponent): string {
  const urls = ['vcs', 'website'].map((type) => c.externalReferences?.find((r) => r.type === type)?.url.replace(/^git\+/, ''));
  const url = urls.find((u) => u && /^https?:\/\//.test(u));
  return url ? `<a href="${esc(url)}" rel="noopener">${esc(fullName(c))}</a>` : esc(fullName(c));
}

const CATEGORY_CLASS: Record<LicenseCategory, string> = { Permissive: 'ok', 'Weak copyleft': 'warn', Copyleft: 'bad', Unknown: 'none' };
/** Small colored label; `text` must be safe HTML. */
const badge = (css: string, text: string): string => `<span class="badge ${css}">${text}</span>`;

const STYLE = `
:root { color-scheme: light dark; --line: light-dark(#e0e0e0, #3a4552); --head: light-dark(#f5f6f7, #1d232a); --muted: light-dark(#556b82, #a9b4be); }
body { font-family: system-ui, sans-serif; margin: 2rem; background: light-dark(#fff, #12171c); color: light-dark(#131e29, #f5f6f7); }
a { color: light-dark(#0064d9, #4db1ff); }
.muted { color: var(--muted); }
table { border-collapse: collapse; width: 100%; margin-bottom: 2rem; }
th, td { text-align: left; padding: .4rem .75rem; border-bottom: 1px solid var(--line); }
th { background: var(--head); }
.num { text-align: right; }
.narrow { max-width: 56rem; }
.banner { padding: .75rem 1rem; border-radius: .5rem; margin-bottom: 1.25rem; }
.badge { padding: .1rem .5rem; border-radius: .25rem; font-size: .8rem; font-weight: 600; }
.ok { background: light-dark(#e9f6ec, #173a20); color: light-dark(#205c2c, #a9ddb3); }
.warn { background: light-dark(#fff4e0, #45330d); color: light-dark(#8a5a00, #ffd591); }
.bad { background: light-dark(#fdecea, #4a1a16); color: light-dark(#8e1e13, #f3b4ad); }
.none { background: light-dark(#eceff1, #2e3742); color: light-dark(#4a5560, #c5ccd3); }
input { padding: .4rem .6rem; width: 20rem; max-width: 100%; box-sizing: border-box; }`;

const SCRIPT = `
const input = document.getElementById('filter'), count = document.getElementById('count');
const rows = [...document.querySelectorAll('#components tbody tr')];
function update() {
  const term = input.value.trim().toLowerCase();
  let shown = 0;
  for (const row of rows) { row.hidden = !row.textContent.toLowerCase().includes(term); if (!row.hidden) shown++; }
  count.textContent = shown + ' of ' + rows.length + ' components';
}
input.addEventListener('input', update);
update();`;

/**
 * Renders the report.
 * @param sbom CycloneDX document
 * @param label which SBOM this is, for the title
 * @param created time of creation
 * @returns a complete HTML page
 */
export function renderSbomReport(sbom: ReportSbom, label: string, created: Date): string {
  const components = [...(sbom.components ?? [])].sort((a, b) => fullName(a).localeCompare(fullName(b)));
  const byLicense = new Map<string, ReportComponent[]>();
  for (const c of components) for (const l of labelsOf(c)) byLicense.set(l, [...(byLicense.get(l) ?? []), c]);
  const licenses = [...byLicense].map(([name, used]) => ({ name, used, ...classifyLicense(name) })).sort((a, b) => b.used.length - a.used.length || a.name.localeCompare(b.name));
  const flagged = licenses.filter((l) => l.flagged);
  const osi = (v: boolean | null): string => (v === null ? badge('none', 'Unknown') : v ? badge('ok', 'Yes') : badge('warn', 'No'));

  const banner = flagged.length
    ? `<div class="banner narrow bad"><strong>Licenses to check (not OSI approved, or strong copyleft):</strong><ul>${flagged
        .map((l) => `<li>${esc(l.name)}: ${l.used.map((c) => esc(`${fullName(c)} ${c.version ?? ''}`.trim())).join(', ')}</li>`)
        .join('')}</ul></div>`
    : `<div class="banner narrow ok"><strong>No license needs a check: none is strong copyleft, and all are OSI approved or accepted by this project (Creative Commons, PSF-2.0).</strong></div>`;
  const licenseRows = licenses
    .map((l) => `<tr><td>${esc(l.name)}</td><td class="num">${l.used.length}</td><td class="num">${((l.used.length / components.length) * 100).toFixed(1)} %</td><td>${osi(l.osiApproved)}</td><td>${badge(CATEGORY_CLASS[l.category], l.category)}</td></tr>`)
    .join('\n');
  const componentRows = components.map((c) => `<tr><td>${nameCell(c)}</td><td>${esc(c.version ?? '')}</td><td>${esc(labelsOf(c).join(', '))}</td></tr>`).join('\n');
  const project = sbom.metadata?.component;
  const title = `SBOM: ${label}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${esc(title)}</h1>
<p class="muted">${esc(`${project?.name ?? ''} ${project?.version ?? ''}`.trim())} · ${components.length} third-party components · ${created.toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<h2>Licenses</h2>
${banner}
<table class="narrow">
<thead><tr><th>License</th><th class="num">Components</th><th class="num">Share</th><th>OSI approved</th><th>Category</th></tr></thead>
<tbody>${licenseRows}</tbody>
</table>
<h2>Components</h2>
<p><label>Filter by name, version or license<br><input id="filter" type="search"></label></p>
<p id="count" class="muted" role="status"></p>
<table id="components">
<thead><tr><th>Name</th><th>Version</th><th>License</th></tr></thead>
<tbody>${componentRows}</tbody>
</table>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
