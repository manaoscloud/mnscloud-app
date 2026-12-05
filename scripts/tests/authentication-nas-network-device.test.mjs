import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const path = new URL(
  '../../src/app/pages/authentication/network-devices/network-devices.ts',
  import.meta.url,
);
const page = readFileSync(path, 'utf8');

function loadHelper() {
  const start = page.indexOf('const NAS_DEFAULT_DICTIONARY');
  const fnStart = page.indexOf('export function suggestedDictionaryToApply');
  const fnEnd = page.indexOf('\n}\n', fnStart) + 3;
  const source = `${page.slice(start, page.indexOf('\n', start))}
${page.slice(page.indexOf('const NAS_DICTIONARIES'), page.indexOf('\n', page.indexOf('const NAS_DICTIONARIES')))}
${page.slice(fnStart, fnEnd).replace('export ', '')}
return suggestedDictionaryToApply;`;
  const js = ts.transpile(source, { target: ts.ScriptTarget.ES2022 });
  return Function(js)();
}

test('suggestion applies only on create while the dictionary is the form default', () => {
  const apply = loadHelper();
  assert.equal(apply('huawei', false, 'mikrotik'), 'huawei');
  assert.equal(apply('huawei', true, 'mikrotik'), null);
  assert.equal(apply('huawei', false, 'juniper'), null);
  assert.equal(apply(null, false, 'mikrotik'), null);
  assert.equal(apply('unknown', false, 'mikrotik'), null);
});

test('page wires the device select, column, permission gate and suggestion endpoint', () => {
  assert.match(page, /endpoint: 'network\/devices\?status=1'/);
  assert.match(page, /labelField: 'NwdName'/);
  assert.match(page, /tenant\.network\.devices\.read/);
  assert.match(page, /authentication\/network-devices\/radius-suggestion\?networkDeviceUUID=/);
  assert.match(page, /field: 'NetworkDeviceName'/);
  assert.match(page, /networkDeviceUUID: ''/);
});
