#!/usr/bin/env node
// Fixed CRUD action labels use the same Roboto glyph model as check:nav.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const locales = ['pt-BR', 'en-US', 'es-ES'];
const widths = JSON.parse(readFileSync(join(root, 'src/app/layout/navigation/nav-label-widths.json')));
const dictionaries = Object.fromEntries(
  locales.map((locale) => [
    locale,
    JSON.parse(readFileSync(join(root, 'public/i18n/' + locale + '.json'))),
  ]),
);
const css = readFileSync(join(root, 'src/styles.scss'), 'utf8');
const widthMatch = css.match(/--crud-action-button-width:\s*([\d.]+)px/);
const buttonWidth = Number(widthMatch?.[1] ?? 120);
// The app's compact outlined-button rule uses 10px inline padding; CRUD icons are 18px with 4px gap.
const horizontalPadding = 10 * 2;
const iconWidth = 18;
const iconGap = 4;
const budget = buttonWidth - horizontalPadding - iconWidth - iconGap;
const glyphs = widths.glyphs500;
const widest = Math.max(...Object.values(glyphs));
const textWidth = (text) =>
  [...text].reduce((sum, char) => sum + (glyphs[char] ?? widest), 0) * 14;
const glossary = new Set(['CSV', 'SSH', 'PDF', 'XML', 'API', 'DNS', 'IP', 'VPN', 'PIX', 'NF-e']);
const errors = [];
const labels = [];
const resolve = (key, locale) => dictionaries[locale][key] ?? key;
const check = (file, line, key) => {
  for (const locale of locales) {
    const label = resolve(key, locale);
    const px = textWidth(label);
    labels.push({ file, key, locale, label, px: Math.ceil(px) });
    if (px > budget)
      errors.push(file + ':' + line + ' ' + key + ' ' + locale + ': ' + label + ' is ' + Math.ceil(px) + 'px; budget ' + budget + 'px');
    if (/\.{3}|…/.test(label) || label.split(/\s+/).some((word) => word.endsWith('.') && !glossary.has(word)))
      errors.push(file + ':' + line + ' ' + key + ' ' + locale + ': dotted abbreviation or ellipsis in "' + label + '"');
  }
};
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (path.endsWith('.ts') && !path.endsWith('.spec.ts')) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/\b(?:createLabel|addLabel):\s*['"]([^'"]+)['"]/g)) {
        const line = source.slice(0, match.index).split('\n').length;
        check(relative(root, path), line, match[1]);
      }
    }
  }
}
walk(join(root, 'src/app'));
const template = readFileSync(join(root, 'src/app/shared/crud/configurable-crud/configurable-crud-page.html'), 'utf8');
if (!template.includes('[matTooltip]="(config.createTooltip ?? config.createTitle ?? config.createLabel ?? \'New\') | transloco"'))
  errors.push('configurable-crud-page.html: create actions must expose the full create tooltip and aria-label');
for (const key of ['CSV', 'Print', 'Apply', 'Clear']) check('src/app/shared/crud/configurable-crud/configurable-crud-page.html', 1, key);
for (const key of ['logs.search.saveViewShort', 'logs.search.deleteViewShort']) check('src/app/shared/log-viewer/log-viewer.html', 1, key);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('button labels pass: ' + labels.length + ' measurements; budget ' + budget + 'px (width ' + buttonWidth + 'px, padding ' + horizontalPadding + 'px, icon ' + iconWidth + 'px, gap ' + iconGap + 'px)');
