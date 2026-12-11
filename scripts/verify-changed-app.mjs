#!/usr/bin/env node
import { directoryCrud } from './crud-discovery.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';

const [base, head] = process.argv.slice(2);

if (!base || !head) {
  console.error('Usage: node scripts/verify-changed-app.mjs <base-sha> <head-sha>');
  process.exit(2);
}

const root = process.cwd();
const changedFiles = execFileSync('git', ['diff', '--name-only', `${base}..${head}`], {
  encoding: 'utf8',
})
  .split('\n')
  .map((path) => path.trim())
  .filter(Boolean);

const appFiles = changedFiles.filter(
  (path) => path.startsWith('src/app/') && ['.ts', '.html', '.json'].includes(extname(path)),
);

function run(command, args) {
  console.log(`> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { stdio: 'inherit' });
}

function hasCrudTemplate(path) {
  if (!existsSync(path) || !statSync(path).isDirectory()) return false;
  return directoryCrud(path).length > 0;
}

function findCrudRoot(file) {
  let current = dirname(resolve(root, file));
  const pagesRoot = resolve(root, 'src/app/pages');

  while (current.startsWith(pagesRoot)) {
    if (hasCrudTemplate(current)) return relative(root, current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

if (appFiles.length) {
  run('node', ['scripts/check-angular-baseline.mjs', '--strict', ...appFiles]);
}

run('node', [
  '--test',
  'scripts/crud-discovery.test.mjs',
  'scripts/validate-crud-fk-quick-create.test.mjs',
  'scripts/validate-crud-inventory.test.mjs',
  'scripts/pay-payment-crud.test.mjs',
  'scripts/pay-i18n-coverage.test.mjs',
  'scripts/pay-error.test.mjs',
  'scripts/validate-nav-labels.test.mjs',
  'scripts/tests/crm-form-contract.test.mjs',
  'scripts/tests/pabx-media-playback.test.mjs',
  'scripts/tests/capacity-scope.test.mjs',
  'scripts/tests/capacity-expiry.test.mjs',
  'scripts/tests/nav-resource-access.test.mjs',
  'scripts/tests/conversations-usage.test.mjs',
  'scripts/tests/vps-image-access.test.mjs',
  'scripts/validate-dialog-report-button.test.mjs',
  'scripts/validate-global-table.test.mjs',
  'scripts/validate-install-command-dialog.test.mjs',
  'scripts/validate-menus.test.mjs',
  'scripts/validate-page-descriptions.test.mjs',
  'scripts/validate-required-fields.test.mjs',
  'scripts/validate-crud-fields.test.mjs',
  'scripts/validate-crud-list-defaults.test.mjs',
  'scripts/validate-tenant-scope.test.mjs',
]);
run('node', ['scripts/pay-i18n-coverage.mjs']);
run('node', ['scripts/validate-field-help.mjs']);
if (
  changedFiles.some(
    (path) => path.startsWith('src/app/shared/payment/') || path.endsWith('/define-crud.ts'),
  )
) {
  run('node', [
    'scripts/validate-crud-i18n.mjs',
    '--shared',
    'src/app/shared/crud/configurable-crud/define-crud.ts',
  ]);
}
// Pay bank partners and tenant gateways own their CRUD configs (independent domains).
for (const page of [
  'src/app/pages/system/pay/bank-partners',
  'src/app/pages/financial/gateway-accounts',
]) {
  if (changedFiles.some((path) => path.startsWith(page + '/'))) {
    run('node', ['scripts/validate-crud-i18n.mjs', page]);
  }
}
// Sidebar labels follow the Navigation Label Contract app-wide (app.md).
run('node', ['scripts/validate-nav-labels.mjs']);
// The support AI assistant reads the committed App screen catalog (menu, titles, field help).
run('node', ['scripts/generate-app-catalog.mjs', '--check']);
run('node', ['scripts/validate-dashboard-template.mjs']);
run('node', ['scripts/validate-content-pages.mjs']);
// Every dialog header offers "Report problem" (app.md Dialog Report Problem Baseline).
run('node', ['scripts/validate-dialog-report-button.mjs']);
// Global Table Component Baseline (app.md): no table primitive outside the global table.
run('node', ['scripts/validate-global-table.mjs']);
// Generated commands open only through openInstallCommandDialog (app.md Install Command Dialog Baseline).
run('node', ['scripts/validate-install-command-dialog.mjs']);
// Every menu uses the global mns-menu shell and primitives (app.md Menus).
run('node', ['scripts/validate-menus.mjs']);
// Every page header says what the resource is for (app.md Page Description Contract).
run('node', ['scripts/validate-page-descriptions.mjs']);
// Invalid fields turn red, are named and focused on save (app.md Required Field Feedback Baseline).
run('node', ['scripts/validate-required-fields.mjs']);
// Inputs/selects span-1, text areas span-4 with four rows, annotations in the Notes tab
// (app.md Form Field Layout Baseline).
run('node', ['scripts/validate-crud-fields.mjs']);
// Lists open with 5 rows, keep row selection (bulk delete) and translated breadcrumbs
// (app.md List defaults, Bulk Delete Baseline).
run('node', ['scripts/validate-crud-list-defaults.mjs']);
// Endpoint and tenant header only from the route's declared scope (app.md Master pages and tenant data).
run('node', ['scripts/validate-tenant-scope.mjs']);

const crudRoots = [
  ...new Set(
    changedFiles
      .filter((path) => path.startsWith('src/app/'))
      .map(findCrudRoot)
      .filter(Boolean),
  ),
].sort((a, b) => Number(a > b) - Number(a < b));
for (const crudRoot of crudRoots) {
  run('node', ['scripts/validate-crud-template.mjs', crudRoot]);
  run('node', ['scripts/validate-crud-layout.mjs', crudRoot]);
  run('node', ['scripts/validate-crud-i18n.mjs', crudRoot]);
}
// Every CRUD/list page extends ConfigurableCrudPageBase (app-wide, no allowlist).
run('node', ['scripts/validate-crud-inventory.mjs']);
// FK quick-create is enforced app-wide: every searchable FK form field offers in-place creation
// or documents its exemption, and every registry entry loads a configurable CRUD page.
run('node', ['scripts/validate-crud-fk-quick-create.mjs', '--all']);

console.log(
  `Changed-app validation passed for ${appFiles.length} Angular file(s) and ${crudRoots.length} CRUD root(s).`,
);
