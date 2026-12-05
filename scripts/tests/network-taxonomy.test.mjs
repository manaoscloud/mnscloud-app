import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  accessMethodOptions,
  deviceClassOptions,
  lifecycleOptions,
  networkPathOptions,
  orderAdaptersByVendor,
  siteKindOptions,
  suggestedDeviceClass,
} from '../../src/app/pages/network/network-taxonomy.ts';

const taxonomy = {
  deviceClasses: [
    { code: 'router', modelTypes: ['ROUTER', 'NAS'] },
    { code: 'olt', modelTypes: ['OLT'] },
  ],
  modelTypes: [
    { code: 'OLT', deviceClasses: ['olt'], passive: false },
    { code: 'NAS', deviceClasses: ['router', 'server'], passive: false },
    { code: 'SPLITTER', deviceClasses: [], passive: true },
  ],
  accessMethods: ['ssh', 'telnet'],
  lifecycles: ['planned', 'active', 'retired'],
  siteKinds: ['internal', 'customer', 'pop'],
  networkPaths: ['public', 'connector'],
  adapters: [
    { code: 'huawei_vrp', label: 'Huawei', deviceClasses: ['router'], catalogVendors: ['huawei'] },
    {
      code: 'mikrotik_routeros',
      label: 'MikroTik',
      deviceClasses: ['router'],
      catalogVendors: ['mikrotik'],
    },
    { code: 'linux', label: 'Linux', deviceClasses: ['server'], catalogVendors: ['accel-ppp'] },
  ],
};
const values = (options) => options.map((option) => option.value);

test('options are built from the taxonomy codes with the existing label keys', () => {
  assert.deepEqual(deviceClassOptions(taxonomy), [
    { value: 'router', label: 'network.deviceClass.router' },
    { value: 'olt', label: 'network.deviceClass.olt' },
  ]);
  assert.deepEqual(
    lifecycleOptions(taxonomy).map((option) => option.label),
    ['network.lifecycle.planned', 'network.lifecycle.active', 'network.lifecycle.retired'],
  );
  assert.equal(networkPathOptions(taxonomy)[1].label, 'network.path.connector');
  assert.equal(accessMethodOptions(taxonomy)[0].label, 'network.method.ssh');
  assert.deepEqual(values(siteKindOptions(taxonomy, true)), ['internal', 'pop']);
  assert.equal(siteKindOptions(taxonomy, false).length, 3);
  // While the taxonomy loads the selects are empty (the page shows them as loading).
  assert.deepEqual(deviceClassOptions(undefined), []);
  assert.deepEqual(siteKindOptions(undefined, false), []);
});

test('the device class suggested by a model is the first allowed class of its type', () => {
  assert.equal(suggestedDeviceClass(taxonomy, 'OLT'), 'olt');
  assert.equal(suggestedDeviceClass(taxonomy, 'NAS'), 'router');
  assert.equal(suggestedDeviceClass(taxonomy, 'SPLITTER'), null);
  assert.equal(suggestedDeviceClass(taxonomy, 'UNKNOWN'), null);
  assert.equal(suggestedDeviceClass(undefined, 'OLT'), null);
});

test('adapters of the selected vendor come first and every adapter stays available', () => {
  const options = taxonomy.adapters.map((adapter) => ({ value: adapter.code }));
  assert.deepEqual(values(orderAdaptersByVendor(options, taxonomy, 'mikrotik')), [
    'mikrotik_routeros',
    'huawei_vrp',
    'linux',
  ]);
  assert.deepEqual(values(orderAdaptersByVendor(options, taxonomy, 'ACCEL-PPP')), [
    'linux',
    'huawei_vrp',
    'mikrotik_routeros',
  ]);
  assert.equal(orderAdaptersByVendor(options, taxonomy, ''), options);
  assert.equal(orderAdaptersByVendor(options, taxonomy, 'unknown').length, 3);
});

test('no static class, lifecycle, method, path or site kind list remains in network-options.ts', () => {
  const source = readFileSync('src/app/pages/network/network-options.ts', 'utf8');
  for (const name of [
    'DEVICE_CLASS_OPTIONS',
    'LIFECYCLE_OPTIONS',
    'ACCESS_METHOD_OPTIONS',
    'NETWORK_PATH_OPTIONS',
    'SITE_KIND_OPTIONS',
    'enumOptions',
  ])
    assert.equal(source.includes(name), false, name);
  for (const code of ['hypervisor', 'planned', 'retired', 'partner_pop', 'mgmt_vpn'])
    assert.equal(source.includes(`'${code}'`), false, code);
});

test('the device form suggests the class from the model and the page loads the taxonomy', () => {
  const fields = readFileSync('src/app/pages/network/network-catalog-fields.ts', 'utf8');
  assert.match(fields, /deviceClass: 'SuggestedDeviceClass'/);
  assert.match(fields, /fillReplacesCreateDefault: true/);
  const service = readFileSync('src/app/pages/network/network-taxonomy.service.ts', 'utf8');
  assert.match(service, /devices\/taxonomy/);
});
