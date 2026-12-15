import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Public Sans is the Neo brand font; only the Neo build loads it
export const NEO_FONT_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />';

export const NEO_ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';

// where each theme declares --color-bg; the inline first-paint background is
// read from here so it can never drift from the color the app itself paints
const APP_STYLESHEET = 'src/index.css';
const BACKGROUND_PROPERTY = '--color-bg';
const ORIGINAL_SELECTOR = ':root';
const NEO_SELECTOR = ":root[data-theme='neo']";

const GOOGLE_FONTS_LINK = /<link\b[^>]*\bhref="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>/g;
const NON_BLOCKING_STYLESHEET = `rel="preload" as="style" onload="this.onload=null;this.rel='stylesheet'"`;

function isNeo(theme: string | undefined): boolean {
  return theme === 'neo';
}

function escapeRegExp(text: string): string {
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
// Preloading keeps its fetch priority without blocking; the fonts already use
// display=swap, so text never waited on the font files themselves anyway.
export function deferGoogleFonts(html: string): string {
  return html.replace(GOOGLE_FONTS_LINK, (link) => link.replace('rel="stylesheet"', NON_BLOCKING_STYLESHEET));
}

// Both themes are dark, but their background lives in the bundled CSS, so
// until it applies (in dev it is injected by JS) the browser paints its default
// white canvas. This makes the very first paint the theme's own background.
function paintBackgroundFirst(html: string, background: string): string {
  return html.replace(
    '<head>',
    `<head>\n    <meta name="color-scheme" content="dark" />\n    <style>html{background:${background}}</style>`,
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
  return deferGoogleFonts(paintBackgroundFirst(themed, background));
}

export function theme(): Plugin {
  let themeName: string | undefined;
  let outDir = 'dist';
  let stylesheetPath = APP_STYLESHEET;
  return {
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
}
