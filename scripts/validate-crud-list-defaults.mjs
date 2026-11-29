#!/usr/bin/env node
// CRUD list defaults (app.md "List defaults" and "Bulk Delete Baseline"): app-wide, no allowlist.
//
// - Lists open with 5 rows: `initialPageSize` other than 5 needs `// crud-page-size-exempt: <why>`
//   on the line above, and a `pageSizeOptions` literal always offers 5.
// - Row selection and bulk delete are on by default. `bulkDelete: false` needs
//   `// crud-bulk-delete-exempt: <why>` on the line above. When the API has no
//   `DELETE <resource>/bulk`, use `bulkDelete: 'per-row'` (one single delete per selected row).
// - Every route `breadcrumb` key is translated in the three runtime dictionaries.
//
//   node scripts/validate-crud-list-defaults.mjs   (run from the App root)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXEMPT_REASON = /\/\/\s*(crud-page-size-exempt|crud-bulk-delete-exempt):\s*\S/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith('.ts') && !path.endsWith('.spec.ts')) out.push(path);
  }
  return out;
}

function exempted(lines, index, marker) {
  const previous = lines[index - 1] ?? '';
  const match = EXEMPT_REASON.exec(previous);
  return Boolean(match && match[1] === marker);
}

/** Problems of one TypeScript source (exported for the tests). */
export function checkSource(file, source) {
  const problems = [];
  const lines = source.split('\n');
  lines.forEach((line, index) => {
    const where = `${file}:${index + 1}`;
    const pageSize = /\binitialPageSize:\s*(\d+)/.exec(line);
    if (pageSize && pageSize[1] !== '5' && !exempted(lines, index, 'crud-page-size-exempt')) {
      problems.push(
        `${where}: initialPageSize ${pageSize[1]}; lists open with 5 rows (remove it, or say why with // crud-page-size-exempt: <why>)`,
      );
    }
    const options = /\bpageSizeOptions:\s*\[([^\]]*)\]/.exec(line);
    if (options && !options[1].split(',').some((value) => value.trim() === '5')) {
      problems.push(`${where}: pageSizeOptions [${options[1].trim()}] must offer 5`);
    }
    if (
      /\bbulkDelete:\s*false\b/.test(line) &&
      !exempted(lines, index, 'crud-bulk-delete-exempt')
    ) {
      problems.push(
        `${where}: bulkDelete: false removes row selection; use 'per-row' when the API has no /bulk route, or say why with // crud-bulk-delete-exempt: <why>`,
      );
    }
  });
  return problems;
}

function hasKey(dictionary, key) {
  if (typeof dictionary[key] === 'string') return true;
  let node = dictionary;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object' || !(part in node)) return false;
    node = node[part];
  }
  return typeof node === 'string';
}

/** Route breadcrumb keys missing in a dictionary (exported for the tests). */
export function missingBreadcrumbs(routesSource, dictionary) {
  const keys = [...routesSource.matchAll(/\bbreadcrumb:\s*'([^']+)'/g)].map((match) => match[1]);
  return [...new Set(keys)].filter((key) => key.includes('.') && !hasKey(dictionary, key));
}

function main() {
  const root = process.cwd();
  const problems = [];
  for (const file of walk(join(root, 'src/app'))) {
    problems.push(...checkSource(relative(root, file), readFileSync(file, 'utf8')));
  }
  const routes = readFileSync(join(root, 'src/app/app.routes.ts'), 'utf8');
  for (const locale of ['pt-BR', 'en-US', 'es-ES']) {
    const dictionary = JSON.parse(readFileSync(join(root, `public/i18n/${locale}.json`), 'utf8'));
    for (const key of missingBreadcrumbs(routes, dictionary)) {
      problems.push(
        `src/app/app.routes.ts: breadcrumb '${key}' is not translated in ${locale}.json`,
      );
    }
  }
  if (problems.length) {
    console.error(`CRUD list defaults: ${problems.length} problem(s)`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log('CRUD list defaults: OK');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
