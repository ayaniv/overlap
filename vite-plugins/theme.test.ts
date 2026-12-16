import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyThemeToHtml,
  CLOCK_FONT_FILES,
  deferGoogleFonts,
  escapeRegExp,
  inlineStylesheets,
  readThemeBackground,
} from './theme.ts';

const CHARSET = '<meta charset="UTF-8" />';
const HTML = `<!doctype html>\n<html lang="en">\n  <head>\n    ${CHARSET}\n    <title>Overlap</title>\n  </head>\n  <body>\n  </body>\n</html>`;
const BACKGROUND = '#010203';
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400&display=swap';
const HTML_WITH_FONT = HTML.replace('</head>', `  <link\n      href="${FONT_URL}"\n      rel="stylesheet"\n    />\n  </head>`);
const repoRoot = resolve(import.meta.dirname, '..');
const INDEX_CSS = readFileSync(resolve(repoRoot, 'src/index.css'), 'utf8');
const INDEX_HTML = readFileSync(resolve(repoRoot, 'index.html'), 'utf8');
const THEMES = [undefined, 'neo'] as const;
const PUBLIC_DIR = resolve(repoRoot, 'public');
// public/ pages are copied verbatim, so the plugin never gets to defer their fonts
const STATIC_PAGES = readdirSync(PUBLIC_DIR).filter((file) => file.endsWith('.html'));

const CSS = `:root {
  --font-ui: sans-serif;
}

:root {
  --color-bg: #0a0b0f;
  --color-text: #fff;
}

:root[data-theme='neo'] {
  --color-bg: #0a0b0d;
}
`;

// a stylesheet <link> the browser must load before it paints anything; a
// <noscript> fallback is never parsed as markup while scripting is on
function renderBlockingStylesheets(html: string): string[] {
  const parsed = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
  return (parsed.match(/<link\b[^>]*>/g) ?? []).filter((link) => /\brel="stylesheet"/.test(link));
}

describe('applyThemeToHtml', () => {
  it('leaves the original build unmarked and indexable', () => {
    const html = applyThemeToHtml(HTML, undefined, BACKGROUND);
    expect(html).toContain('<html lang="en">');
    expect(html).not.toContain('noindex');
    expect(applyThemeToHtml(HTML, 'original', BACKGROUND)).toBe(html);
  });

  it('marks the Neo build and keeps it out of search results', () => {
    const html = applyThemeToHtml(HTML, 'neo', BACKGROUND);
    expect(html).toContain('<html data-theme="neo" lang="en">');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
  });

  it('loads Public Sans only in the Neo build', () => {
    expect(applyThemeToHtml(HTML, 'neo', BACKGROUND)).toContain('Public+Sans');
    expect(applyThemeToHtml(HTML, undefined, BACKGROUND)).not.toContain('Public+Sans');
  });

  it.each(THEMES)('paints a dark canvas in the theme background right after the charset (theme %s)', (theme) => {
    const html = applyThemeToHtml(HTML_WITH_FONT, theme, BACKGROUND);
    const head = html.slice(html.indexOf(CHARSET));
    expect(head).toMatch(/^<meta charset="UTF-8" \/>\s*<meta name="color-scheme" content="dark" \/>\s*<style>html\{background:#010203\}<\/style>/);
    expect(head.indexOf('<style>')).toBeLessThan(head.indexOf('<link'));
  });

  it('fails loudly when there is no charset to anchor the background to', () => {
    expect(() => applyThemeToHtml(HTML.replace(CHARSET, ''), undefined, BACKGROUND)).toThrow(/charset/);
  });

  it.each(THEMES)('loads Google Fonts without blocking first paint (theme %s)', (theme) => {
    const html = applyThemeToHtml(HTML_WITH_FONT, theme, BACKGROUND);
    expect(renderBlockingStylesheets(html)).toEqual([]);
    expect(html).toMatch(
      /<link\s+href="https:\/\/fonts\.googleapis\.com\/css2\?family=Space\+Grotesk[^"]*"\s+rel="preload" as="style" onload="this\.onload=null;this\.rel='stylesheet'"\s+\/>/,
    );
  });

  it.each([
    [undefined, 'jetbrainsmono'],
    ['neo', 'publicsans'],
  ] as const)('preloads the clock-time font file from the end of <body> (theme %s)', (theme, family) => {
    const html = applyThemeToHtml(HTML, theme, BACKGROUND);
    const preload = `<link rel="preload" as="font" type="font/woff2" crossorigin href="${CLOCK_FONT_FILES[theme === 'neo' ? 'neo' : 'original']}" />`;
    expect(preload).toContain(`/s/${family}/`);
    // a font preload in <head> makes Chrome hold first paint for it (~100ms)
    expect(html).toMatch(new RegExp(`${escapeRegExp(preload)}\\s*</body>`));
    expect(html.indexOf(preload)).toBeGreaterThan(html.indexOf('</head>'));
  });

  it('fails loudly when there is no </body> to put the font preload in', () => {
    expect(() => applyThemeToHtml(HTML.replace('<body>\n  </body>\n', ''), undefined, BACKGROUND)).toThrow(/<\/body>/);
  });

  it.each(THEMES)('paints the real index.html in its theme background right after the charset (theme %s)', (theme) => {
    const background = readThemeBackground(INDEX_CSS, theme);
    const html = applyThemeToHtml(INDEX_HTML, theme, background);
    expect(html).toMatch(new RegExp(`<meta charset="UTF-8" />\\s*<meta name="color-scheme" content="dark" />\\s*<style>html\\{background:${background}\\}</style>`));
  });

  it.each(THEMES)('leaves no render-blocking stylesheet in the real index.html (theme %s)', (theme) => {
    const html = applyThemeToHtml(INDEX_HTML, theme, readThemeBackground(INDEX_CSS, theme));
    expect(renderBlockingStylesheets(html)).toEqual([]);
  });
});

describe('deferGoogleFonts', () => {
  it('keeps a stylesheet fallback for visitors without JavaScript', () => {
    const html = deferGoogleFonts(HTML_WITH_FONT);
    expect(html).toMatch(/<noscript><link\s+href="https:\/\/fonts\.googleapis\.com\/css2\?family=Space\+Grotesk[^"]*"\s+rel="stylesheet"\s+\/><\/noscript>/);
  });

  it('leaves already-deferred markup alone', () => {
    const once = deferGoogleFonts(HTML_WITH_FONT);
    expect(deferGoogleFonts(once)).toBe(once);
  });
});

describe('inlineStylesheets', () => {
  const BUILT = `<head>\n    <script type="module" crossorigin src="/assets/index-a.js"></script>\n    <link rel="stylesheet" crossorigin href="/assets/index-a.css">\n  </head>`;

  it('replaces a built stylesheet link with its contents and reports the file it used', () => {
    const result = inlineStylesheets(BUILT, (fileName) => (fileName === 'assets/index-a.css' ? 'body{color:red}' : undefined));
    expect(result.html).toContain('<style>body{color:red}</style>');
    expect(renderBlockingStylesheets(result.html)).toEqual([]);
    expect(result.inlinedFiles).toEqual(['assets/index-a.css']);
  });

  it('leaves third-party font links alone', () => {
    const html = deferGoogleFonts(HTML_WITH_FONT);
    expect(inlineStylesheets(html, () => undefined)).toEqual({ html, inlinedFiles: [] });
  });

  it('fails loudly when a linked stylesheet is not in the build output', () => {
    expect(() => inlineStylesheets(BUILT, () => undefined)).toThrow(/assets\/index-a\.css/);
  });

  it('refuses CSS that would close the inline <style> element early', () => {
    expect(() => inlineStylesheets(BUILT, () => 'a::after{content:"</style>"}')).toThrow(/<\/style/);
  });
});

describe('readThemeBackground', () => {
  it('reads the original background from the :root block that declares it', () => {
    expect(readThemeBackground(CSS, undefined)).toBe('#0a0b0f');
  });

  it('reads the Neo background from its own block', () => {
    expect(readThemeBackground(CSS, 'neo')).toBe('#0a0b0d');
  });

  it('reads both backgrounds from the app stylesheet', () => {
    expect(readThemeBackground(INDEX_CSS, undefined)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(readThemeBackground(INDEX_CSS, 'neo')).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('fails loudly when the stylesheet no longer declares a background', () => {
    expect(() => readThemeBackground(':root {\n  --color-text: #fff;\n}\n', undefined)).toThrow(/--color-bg/);
    expect(() => readThemeBackground(CSS.replace('--color-bg: #0a0b0d;', ''), 'neo')).toThrow(/data-theme='neo'/);
  });
});

describe('static pages', () => {
  it.each(STATIC_PAGES)('%s does not block first paint on Google Fonts', (file) => {
    const html = readFileSync(resolve(PUBLIC_DIR, file), 'utf8');
    expect(deferGoogleFonts(html)).toBe(html);
  });
});
