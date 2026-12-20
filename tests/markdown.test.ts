// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { escapeHtml, renderMarkdown } from '../src/ui/markdown';

describe('renderMarkdown', () => {
  it('renders headings, paragraphs, rules and quotes', () => {
    expect(renderMarkdown('# Title\n\nSome *text* and **bold**.\n\n---\n> quoted\n> line')).toBe(
      '<h2>Title</h2>\n<p>Some <em>text</em> and <strong>bold</strong>.</p>\n<hr>\n<blockquote>quoted line</blockquote>',
    );
    expect(renderMarkdown('#### Deep')).toBe('<h5>Deep</h5>');
  });
  it('renders bullet and numbered lists and joins paragraph lines', () => {
    expect(renderMarkdown('- a\n- b\n\n1. one\n2) two')).toBe('<ul><li>a</li><li>b</li></ul>\n<ol><li>one</li><li>two</li></ol>');
    expect(renderMarkdown('first\nsecond')).toBe('<p>first second</p>');
    expect(renderMarkdown('text\n- item')).toBe('<p>text</p>\n<ul><li>item</li></ul>');
  });
  it('renders code without formatting its content', () => {
    expect(renderMarkdown('Use `a *b* c` here')).toBe('<p>Use <code>a *b* c</code> here</p>');
    expect(renderMarkdown('```\n<b>x</b>\n# not a heading\n```')).toBe('<pre><code>&lt;b&gt;x&lt;/b&gt;\n# not a heading</code></pre>');
  });
  it('renders links only for http, https and mailto', () => {
    expect(renderMarkdown('[Site](https://example.com/a?x=1&y=2)')).toBe('<p><a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">Site</a></p>');
    expect(renderMarkdown('[Mail](mailto:a@b.c)')).toContain('href="mailto:a@b.c"');
    expect(renderMarkdown('[bad](javascript:alert(1))')).not.toContain('<a');
    expect(renderMarkdown('[bad](data:text/html;base64,AAAA)')).not.toContain('<a');
  });
  it('never lets raw HTML through (XSS)', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[x](https://a.b/" onmouseover="alert(1))\n\n**<b onclick=x>**');
    expect(html).not.toMatch(/<script|<img|<b /i);
    expect(html).not.toContain('onmouseover="');
    expect(html).toContain('&lt;script&gt;');
  });
  it('treats the Unicode line and paragraph separators as line breaks', () => {
    expect(renderMarkdown('# a\u2028b')).toBe('<h2>a</h2>\n<p>b</p>');
    expect(renderMarkdown('# a\u2029# b')).toBe('<h2>a</h2>\n<h2>b</h2>');
  });
  it('does not format the address of a link, but its label', () => {
    expect(renderMarkdown('[a](https://x.y/_foo_/*b*) foo_ bar')).toBe('<p><a href="https://x.y/_foo_/*b*" target="_blank" rel="noopener noreferrer">a</a> foo_ bar</p>');
    expect(renderMarkdown('*[**a** `c`](https://x.y)*')).toBe('<p><em><a href="https://x.y" target="_blank" rel="noopener noreferrer"><strong>a</strong> <code>c</code></a></em></p>');
  });
  it('handles empty input and windows line endings', () => {
    expect(renderMarkdown('')).toBe('');
    expect(renderMarkdown('a\r\n\r\nb')).toBe('<p>a</p>\n<p>b</p>');
    expect(escapeHtml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&#39;');
  });
});
