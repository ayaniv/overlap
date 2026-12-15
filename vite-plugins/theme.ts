import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Public Sans is the Neo brand font; only the Neo build loads it
export const NEO_FONT_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />';

// The latin woff2 of each theme's --font-time family (src/index.css), as the
// Google Fonts CSS above serves it to current browsers. They are variable
// fonts, so one file covers every weight. Preloading it starts the download at
// HTML commit instead of after the font CSS arrives, so the clock digits swap
// from the fallback font early, or not at all. If Google ships a new version
// the preload just goes unused (a console warning) and fonts still load.
export const CLOCK_FONT_FILES = {
  original: 'https://fonts.gstatic.com/s/jetbrainsmono/v24/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwgknk-4.woff2',
  neo: 'https://fonts.gstatic.com/s/publicsans/v21/ijwRs572Xtc6ZYQws9YVwnNGfJ7QwOk1.woff2',
} as const;

export const NEO_ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';

// where each theme declares --color-bg; the inline first-paint background is
// read from here so it can never drift from the color the app itself paints
const APP_STYLESHEET = 'src/index.css';
const BACKGROUND_PROPERTY = '--color-bg';
const ORIGINAL_SELECTOR = ':root';
const NEO_SELECTOR = ":root[data-theme='neo']";

const CHARSET_META = /<meta charset="[^"]*"\s*\/?>/i;
// an existing <noscript> fallback is matched first so it is never deferred again
const GOOGLE_FONTS_LINK = /<noscript>[\s\S]*?<\/noscript>|<link\b[^>]*\bhref="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>/g;
const NON_BLOCKING_STYLESHEET = `rel="preload" as="style" onload="this.onload=null;this.rel='stylesheet'"`;
const STYLESHEET_LINK = /<link\b[^>]*\brel="stylesheet"[^>]*>/g;
const EXTERNAL_URL = /^(https?:)?\/\//;

function isNeo(theme: string | undefined): boolean {
  return theme === 'neo';
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The value of --color-bg in the last top-level `selector { ... }` block that
// declares it, matching how the cascade resolves repeated :root blocks.
export function readThemeBackground(css: string, theme: string | undefined): string {
  const selector = isNeo(theme) ? NEO_SELECTOR : ORIGINAL_SELECTOR;
  const blocks = css.matchAll(new RegExp(`^${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, 'gm'));
  const declaration = new RegExp(`${BACKGROUND_PROPERTY}\\s*:\\s*([^;]+);`);
  const backgrounds = [...blocks]
    .map((block) => block[1].match(declaration)?.[1].trim())
    .filter((value) => value !== undefined);
  const background = backgrounds.at(-1);
  if (background === undefined) {
    throw new Error(`overlap:theme: no ${BACKGROUND_PROPERTY} declared in a "${selector} { }" block of ${APP_STYLESHEET}`);
  }
  return background;
}

// A Google Fonts stylesheet in <head> blocks the first paint for a round trip
// to two more origins, long enough to show the browser's white canvas.
// Preloading keeps its fetch priority without blocking; the <noscript> copy
// still styles the page for visitors with JavaScript off.
export function deferGoogleFonts(html: string): string {
  return html.replace(GOOGLE_FONTS_LINK, (match) => {
    const isBlocking = !match.startsWith('<noscript>') && match.includes('rel="stylesheet"');
    if (!isBlocking) return match;
    return `${match.replace('rel="stylesheet"', NON_BLOCKING_STYLESHEET)}<noscript>${match}</noscript>`;
  });
}

// Both themes are dark, but their background lives in the app stylesheet, so
// until it applies (in dev it is injected by JS) the browser paints its
// default white canvas. This makes the very first paint the theme's own
// background.
function paintBackgroundFirst(html: string, background: string): string {
  const charset = html.match(CHARSET_META);
  if (charset === null) {
    throw new Error('overlap:theme: index.html has no <meta charset> to put the first-paint background after');
  }
  return html.replace(
    charset[0],
    `${charset[0]}\n    <meta name="color-scheme" content="dark" />\n    <style>html{background:${background}}</style>`,
  );
}

// Starts the clock font download at HTML commit instead of after the font CSS
// arrives. It sits at the end of <body> because Chrome holds the first paint
// (about 100ms, measured) for a font preloaded from <head>; the preload
// scanner still finds it as soon as the HTML is read.
function preloadClockFont(html: string, theme: string | undefined): string {
  if (!html.includes('</body>')) {
    throw new Error('overlap:theme: index.html has no </body> to put the clock font preload before');
  }
  const fontFile = CLOCK_FONT_FILES[isNeo(theme) ? 'neo' : 'original'];
  return html.replace(
    '</body>',
    `  <link rel="preload" as="font" type="font/woff2" crossorigin href="${fontFile}" />\n  </body>`,
  );
}

// The Neo build is a second deployment of the same clock. It sets
// data-theme="neo" on <html> before any CSS or script runs, so the page never
// shows the original colors first, and it opts out of search results so it
// does not compete with overlapclock.com.
function applyNeoMarkup(html: string): string {
  return html
    .replace(/<html(\s|>)/, '<html data-theme="neo"$1')
    .replace('</head>', `    <meta name="robots" content="noindex, nofollow" />\n    ${NEO_FONT_LINK}\n  </head>`);
}

export function applyThemeToHtml(html: string, theme: string | undefined, background: string): string {
  const themed = isNeo(theme) ? applyNeoMarkup(html) : html;
  return deferGoogleFonts(preloadClockFont(paintBackgroundFirst(themed, background), theme));
}

// Even a same-origin stylesheet blocks first paint for one round trip, which
// on a slow link is still a visible white window. Inlining the (small) app
// stylesheet lets the page paint at HTML commit. `readAsset` returns a built
// file's CSS by its output path, or undefined when the build has no such file.
export function inlineStylesheets(
  html: string,
  readAsset: (fileName: string) => string | undefined,
): { html: string; inlinedFiles: string[] } {
  const inlinedFiles: string[] = [];
  const inlined = html.replace(STYLESHEET_LINK, (link) => {
    const href = link.match(/\bhref="([^"]+)"/)?.[1];
    if (href === undefined || EXTERNAL_URL.test(href)) return link;
    const fileName = href.replace(/^\//, '');
    const css = readAsset(fileName);
    if (css === undefined) throw new Error(`overlap:theme: ${fileName} is linked from index.html but missing from the build`);
    if (/<\/style/i.test(css)) throw new Error(`overlap:theme: ${fileName} contains "</style" and cannot be inlined safely`);
    inlinedFiles.push(fileName);
    return `<style>${css}</style>`;
  });
  return { html: inlined, inlinedFiles };
}

// Runs after Vite links the built CSS. The dev server has no bundle and
// injects CSS through JS; the inline background already covers that case.
function inlineAppStylesheet(): Plugin {
  return {
    name: 'overlap:inline-stylesheet',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (bundle === undefined) return html;
        const result = inlineStylesheets(html, (fileName) => {
          const asset = bundle[fileName];
          return asset?.type === 'asset' && typeof asset.source === 'string' ? asset.source : undefined;
        });
        // nothing else links the entry CSS, so the file would ship unused
        for (const fileName of result.inlinedFiles) delete bundle[fileName];
        return result.html;
      },
    },
  };
}

export function theme(): Plugin[] {
  let themeName: string | undefined;
  let outDir = 'dist';
  let stylesheetPath = APP_STYLESHEET;
  const themePlugin: Plugin = {
    name: 'overlap:theme',
    configResolved(config) {
      themeName = config.env.VITE_THEME;
      outDir = config.build.outDir;
      stylesheetPath = join(config.root, APP_STYLESHEET);
    },
    // read on every transform so the dev server picks up a color change
    transformIndexHtml(html) {
      const background = readThemeBackground(readFileSync(stylesheetPath, 'utf8'), themeName);
      return applyThemeToHtml(html, themeName, background);
    },
    // public/robots.txt invites crawlers; the Neo build replaces it after
    // Vite copies public/, so the static pages are not indexed either
    closeBundle() {
      if (isNeo(themeName)) writeFileSync(join(outDir, 'robots.txt'), NEO_ROBOTS_TXT);
    },
  };
  return [themePlugin, inlineAppStylesheet()];
}
