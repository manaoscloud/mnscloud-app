import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSource, missingBreadcrumbs } from './validate-crud-list-defaults.mjs';

test('a page size other than 5 needs a reason', () => {
  assert.equal(checkSource('a.ts', '  initialPageSize: 50,').length, 1);
  assert.equal(checkSource('a.ts', '  initialPageSize: 5,').length, 0);
  assert.equal(
    checkSource('a.ts', '  // crud-page-size-exempt: wall display\n  initialPageSize: 25,').length,
    0,
  );
  assert.equal(
    checkSource('a.ts', '  // crud-page-size-exempt:\n  initialPageSize: 25,').length,
    1,
  );
});

test('page size options always offer 5', () => {
  assert.equal(checkSource('a.ts', '  pageSizeOptions: [10, 25, 100],').length, 1);
  assert.equal(checkSource('a.ts', '  pageSizeOptions: [5, 10, 25, 100],').length, 0);
});

test('turning bulk delete off needs a reason; per-row is accepted', () => {
  assert.equal(checkSource('a.ts', '  bulkDelete: false,').length, 1);
  assert.equal(checkSource('a.ts', "  bulkDelete: 'per-row',").length, 0);
  assert.equal(
    checkSource('a.ts', '  // crud-bulk-delete-exempt: audited one by one\n  bulkDelete: false,')
      .length,
    0,
  );
  assert.equal(
    checkSource('a.ts', '  // crud-page-size-exempt: wrong marker\n  bulkDelete: false,').length,
    1,
  );
});

test('route breadcrumb keys must be translated', () => {
  const routes =
    "data: { breadcrumb: 'network.sites' }, data: { breadcrumb: 'network.connectors' }";
  assert.deepEqual(missingBreadcrumbs(routes, { 'network.sites': 'Sites' }), [
    'network.connectors',
  ]);
  assert.deepEqual(missingBreadcrumbs(routes, { network: { sites: 'S', connectors: 'C' } }), []);
});
