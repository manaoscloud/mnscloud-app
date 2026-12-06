import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(
  new URL('../../src/app/pages/infragis/management/management.ts', import.meta.url),
  'utf8',
);
const base = readFileSync(
  new URL(
    '../../src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts',
    import.meta.url,
  ),
  'utf8',
);

test('asset form links the Network site and device, device filtered by the chosen site', () => {
  assert.match(page, /endpoint: 'network\/sites\?status=1'/);
  assert.match(page, /endpoint: 'network\/devices\?status=1'/);
  assert.match(page, /parameters: \{ siteUUID: 'networkSiteUUID' \}/);
  assert.match(page, /optionalParameters: true/);
  assert.match(page, /source: 'NetworkSiteUUID'/);
  assert.match(page, /selectedLabelField: 'NetworkDeviceName'/);
  assert.match(page, /tenant\.network\.sites\.read/);
  assert.match(page, /tenant\.network\.devices\.read/);
  assert.match(base, /optionalParameters\?: boolean/);
});

test('asset type form offers only passive system catalog models', () => {
  assert.match(page, /network\/equipment-models\?origin=system&status=1/);
  assert.match(page, /\['OPTICAL_CABLE', 'UTP_CABLE', 'SPLITTER'\]/);
  assert.match(page, /key: 'catalogModelUUID'/);
  assert.match(page, /selectedLabelField: 'CatalogModelName'/);
});

test('every new lookup is not quick-creatable and says why', () => {
  const reasons = page.match(/quickCreateExemptReason:/g) ?? [];
  assert.ok(reasons.length >= 5);
});

test('links the operator cannot read are never sent', () => {
  assert.match(page, /withoutUnreadableNetworkLinks\(values/);
});
