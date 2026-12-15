#!/usr/bin/env node
// Action Button Label Contract gate (app.md). Scan source templates so new fixed actions cannot
// evade the contract. Width constants mirror the compiled Material 3 theme and styles.scss.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const locales = ['pt-BR', 'en-US', 'es-ES'];
const widths = JSON.parse(readFileSync(join(root, 'src/app/layout/navigation/nav-label-widths.json')));
const dictionaries = Object.fromEntries(locales.map((locale) => [
  locale,
  JSON.parse(readFileSync(join(root, `public/i18n/${locale}.json`))),
]));
const css = readFileSync(join(root, 'src/styles.scss'), 'utf8');
const buttonWidth = Number(css.match(/--crud-action-button-width:\s*([\d.]+)px/)?.[1] ?? 120);
// Material 3 emits 24px, but the shared fixed-action rules override it to 10px per side. The
// global mat-icon rule is 22px (styles.scss:291), and CRUD buttons add a 4px icon gap.
// RefreshButtonComponent overrides its icon to 18px and uses an 8px content gap.
const outlinedPadding = 10;
const crudIconWidth = 22;
const crudIconGap = 4;
const refreshIconWidth = 18;
const refreshIconGap = 8;
const crudBudget = buttonWidth - outlinedPadding * 2 - crudIconWidth - crudIconGap;
const refreshBudget = buttonWidth - outlinedPadding * 2 - refreshIconWidth - refreshIconGap;
const glyphs = widths.glyphs500;
const widest = Math.max(...Object.values(glyphs));
const textWidth = (text) => [...text].reduce((sum, char) => sum + (glyphs[char] ?? widest), 0) * 14;
const glossary = new Set(['CSV', 'SSH', 'PDF', 'XML', 'API', 'DNS', 'IP', 'VPN', 'PIX', 'NF-e']);
const errors = [];
const labels = [];
const sources = new Set();
const resolve = (key, locale, file, line) => {
  if (Object.prototype.hasOwnProperty.call(dictionaries[locale], key)) return dictionaries[locale][key];
  errors.push(`${file}:${line} ${key} ${locale}: missing translation key`);
  return key;
};

function check(file, line, key, budget = crudBudget) {
  sources.add(file);
  for (const locale of locales) {
    const label = resolve(key, locale, file, line);
    const px = textWidth(label);
    labels.push({ file, key, locale, label, px: Math.ceil(px), budget });
    if (px > budget) errors.push(`${file}:${line} ${key} ${locale}: ${label} is ${Math.ceil(px)}px; budget ${budget}px`);
    if (/\.{3}|…/.test(label) || label.split(/\s+/).some((word) => word.endsWith('.') && !glossary.has(word))) {
      errors.push(`${file}:${line} ${key} ${locale}: dotted abbreviation or ellipsis in "${label}"`);
    }
  }
}

function lineAt(source, index) { return source.slice(0, index).split('\n').length; }

function filesUnder(dir, result = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesUnder(path, result);
    else if (path.endsWith('.html') || (path.endsWith('.ts') && !path.endsWith('.spec.ts'))) result.push(path);
  }
  return result;
}

function attrs(tag) {
  return Object.fromEntries([...tag.matchAll(/([:\w-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'))?/g)]
    .filter((m) => m[1] !== 'button').map((m) => [m[1], m[2] ?? m[3] ?? '']));
}

function skipFixedButton(tag, context) {
  const a = attrs(tag);
  return context === 'filter-actions-end'
    ? /color\s*=\s*["']warn["']/.test(tag)
    : /dashboard-customize-button/.test(a.class ?? '');
}

function scanTemplate(file, source) {
  // Track HTML nesting so nested Angular control-flow blocks and custom page templates are seen.
  const token = /<\/?([A-Za-z][\w-]*)(\s[^>]*?)?\/?>/g;
  const stack = [];
  for (const match of source.matchAll(token)) {
    const tag = match[0];
    const name = match[1].toLowerCase();
    if (tag.startsWith('</')) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name === name) { stack.splice(i, 1); break; }
      }
      continue;
    }
    const a = attrs(tag);
    const ownContext = (a.class ?? '').split(/\s+/).find((c) => c === 'header-actions' || c === 'filter-actions-end');
    const context = ownContext || stack[stack.length - 1]?.context;
    if (name === 'button' && context && !skipFixedButton(tag, context)) {
      const closing = /<\/button\s*>/g;
      closing.lastIndex = match.index + tag.length;
      const close = closing.exec(source);
      const body = close ? source.slice(match.index + tag.length, close.index) : '';
      const labelBody = body.replace(/<mat-icon\b[^>]*>[\s\S]*?<\/mat-icon\s*>/g, ' ');
      const keys = [...labelBody.matchAll(/["']([^"']+)["']\s*\|\s*(?:transloco|t)\b/g)].map((m) => m[1]);
      if (!keys.length) {
        const literal = labelBody.replace(/<[^>]+>/g, ' ').replace(/{{[^}]+}}/g, ' ').replace(/\s+/g, ' ').trim();
        if (literal) keys.push(literal);
      }
      for (const key of new Set(keys)) check(relative(root, file), lineAt(source, match.index), key);
    }
    if (!tag.endsWith('/>') && !['input', 'img', 'mat-icon'].includes(name)) stack.push({ name, context });
  }
}

for (const file of filesUnder(join(root, 'src/app'))) {
  const source = readFileSync(file, 'utf8');
  if (file.endsWith('.html')) scanTemplate(file, source);
  else {
    for (const match of source.matchAll(/\b(?:createLabel|addLabel):\s*['"]([^'"]+)['"]/g)) {
      check(relative(root, file), lineAt(source, match.index), match[1]);
    }
    for (const match of source.matchAll(/template\s*:\s*`([\s\S]*?)`/g)) scanTemplate(file, match[1]);
  }
}

// Refresh has separate geometry. Keep the established shared label and enforce its actual budget
// without silently altering this shared component.
const refreshFile = 'src/app/shared/refresh-button/refresh-button.ts';
const refreshSource = readFileSync(join(root, refreshFile), 'utf8');
const refreshLine = lineAt(refreshSource, refreshSource.indexOf("label = input('Refresh')"));
for (const locale of locales) {
  const label = resolve('Refresh', locale, refreshFile, refreshLine);
  const px = textWidth(label);
  labels.push({ file: refreshFile, key: 'Refresh', locale, label, px: Math.ceil(px), budget: refreshBudget });
  if (px > refreshBudget) errors.push(`${refreshFile}:${refreshLine} Refresh ${locale}: ${label} is ${Math.ceil(px)}px; budget ${refreshBudget}px`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`button labels scanned: ${sources.size} sources, ${labels.length} measurements`);
  process.exit(1);
}
console.log(`button labels pass: ${sources.size} sources, ${labels.length} measurements; CRUD budget ${crudBudget}px (width ${buttonWidth}px, padding ${outlinedPadding}px/side, icon ${crudIconWidth}px, gap ${crudIconGap}px); refresh budget ${refreshBudget}px (icon ${refreshIconWidth}px, gap ${refreshIconGap}px)`);
