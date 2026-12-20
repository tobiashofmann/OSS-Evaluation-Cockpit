// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Minimal and safe Markdown to HTML renderer for project notes.
 *
 * All input is HTML-escaped first, so raw HTML in a note is shown as text and never executed. Supported: headings
 * (#-####), paragraphs, bullet and numbered lists, block quotes, horizontal rules, fenced and inline code, bold, italic
 * and links (only `http:`, `https:` and `mailto:` targets).
 * @param markdown note text
 * @returns HTML that is safe to use with `v-html`
 */
export function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n?|[\u2028\u2029]/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (/^```/.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) code.push(lines[i]!);
      i++;
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length + 1; // the page title is h1, notes start at h2
      out.push(`<h${level}>${inline(heading[2]!)}</h${level}>`);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]!); i++) quote.push(lines[i]!.replace(/^>\s?/, ''));
      out.push(`<blockquote>${inline(quote.join(' '))}</blockquote>`);
      continue;
    }
    const bullet = /^\s*[-*+]\s+/;
    const numbered = /^\s*\d+[.)]\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const marker = ordered ? numbered : bullet;
      const items: string[] = [];
      for (; i < lines.length && marker.test(lines[i]!); i++) items.push(`<li>${inline(lines[i]!.replace(marker, ''))}</li>`);
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (line.trim() === '') {
      i++;
      continue;
    }
    const para: string[] = [];
    // The first line always belongs to the paragraph, so every round of the outer loop moves on.
    do para.push(lines[i++]!.trim());
    while (i < lines.length && lines[i]!.trim() !== '' && !/^(#{1,4}\s|```|>\s?|\s*[-*+]\s|\s*\d+[.)]\s)/.test(lines[i]!));
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}

/** Escapes the characters that could start markup. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function inline(text: string): string {
  // Finished HTML that must not be formatted again: inline code and the opening tags of links.
  const done: string[] = [];
  let s = escapeHtml(text).replace(/`([^`]+)`/g, (_m, code: string) => `\u0000${done.push(`<code>${code}</code>`) - 1}\u0000`);
  // eslint-disable-next-line no-control-regex
  s = s.replace(/\[([^\]]+)\]\(([^)\s\u0000]+)\)/g, (m, label: string, url: string) => {
    // The URL is already escaped, so it cannot close the attribute; only safe schemes become links.
    return /^(https?:\/\/|mailto:)/i.test(url) ? `\u0000${done.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">`) - 1}\u0000${label}</a>` : m;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
  // eslint-disable-next-line no-control-regex
  return s.replace(/\u0000(\d+)\u0000/g, (_m, n: string) => done[Number(n)] ?? '');
}
