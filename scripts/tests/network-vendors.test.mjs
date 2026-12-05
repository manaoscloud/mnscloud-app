import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import {
  deviceCatalogPayload,
  deviceVendorLabel,
  deviceModelLabel,
  ACTIVE_MODEL_TYPES,
  equipmentSelection,
  equipmentSelectionFromRecord,
} from '../../src/app/pages/network/network-catalog-selection.ts';
import {
  equipmentRow,
  equipmentModelEol,
  equipmentColumns,
  equipmentActions,
  equipmentDetails,
  equipmentEndpoint,
  isTenantEquipment,
  equipmentSort,
} from '../../src/app/pages/network/network-equipment.ts';
import { remoteLookupParameters } from '../../src/app/shared/crud/configurable-crud/remote-lookup-parameters.ts';
import { networkCatalogPermissionAliases } from '../../src/app/core/guards/network-catalog-permissions.ts';
import { NAV_ITEMS } from '../../src/app/layout/navigation/nav-registry.ts';
import { visibleNavigation } from '../../src/app/layout/navigation/nav-visibility.ts';

const read = (path) => readFileSync(path, 'utf8');
const parse = (path) => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
function evaluate(node, source, bindings = {}) {
  const js = ts.transpile(`const result = ${node.getText(source)};`, {
    target: ts.ScriptTarget.ES2022,
  });
  return Function(...Object.keys(bindings), `${js}; return result;`)(...Object.values(bindings));
}
function expressions(path, predicate) {
  const source = parse(path),
    found = [];
  const visit = (node) => {
    if (predicate(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { source, found };
}
// Evaluate the configuration factory without importing Angular or eagerly loading page modules.
// Quick-create metadata comes from the real registry; lazy components are never invoked here.
const registrySource = parse('src/app/shared/crud/configurable-crud/quick-create.ts');
const registryEntries = new Map();
function registryVisit(node) {
  if (
    ts.isPropertyAssignment(node) &&
    [
      'IspVendorIveUUID',
      'IspVendorModelIvmUUID',
      'IspCatalogVendorIcvUUID',
      'IspCatalogModelIcmUUID',
    ].includes(node.name.getText(registrySource))
  ) {
    registryEntries.set(
      node.name.getText(registrySource),
      evaluate(node.initializer, registrySource),
    );
  }
  ts.forEachChild(node, registryVisit);
}
registryVisit(registrySource);
const factorySource = expressions(
  'src/app/pages/network/network-catalog-fields.ts',
  (node) => ts.isFunctionDeclaration(node) && node.name?.text === 'deviceCatalogFields',
);
const factoryJs = ts.transpile(
  factorySource.found[0].getText(factorySource.source).replace(/^export /, ''),
  { target: ts.ScriptTarget.ES2022 },
);
const tenantDeviceCatalogFields = sourceFunction(
  'src/app/pages/network/network-catalog-fields.ts',
  'tenantDeviceCatalogFields',
  {
    quickCreateFor: (key) => registryEntries.get(key),
    ACTIVE_MODEL_TYPES,
    equipmentSelection,
    equipmentSelectionFromRecord,
    deviceVendorLabel,
    deviceModelLabel,
  },
);
const deviceCatalogFields = Function(
  'quickCreateFor',
  'ACTIVE_MODEL_TYPES',
  'tenantDeviceCatalogFields',
  `${factoryJs}; return deviceCatalogFields;`,
)((key) => registryEntries.get(key), ACTIVE_MODEL_TYPES, tenantDeviceCatalogFields);

const network = NAV_ITEMS.find((item) => item.id === 'network');

test('four catalogs belong to Infrastructure Network with explicit tenant and master boundaries', () => {
  assert.equal(network.area, 'infrastructure');
  for (const resource of ['vendors', 'vendor-models']) {
    const item = network.children.find((item) => item.id === `network/${resource}`);
    assert.equal(item.route, `/network/${resource}`);
    assert.equal(item.category, 'equipment');
    assert.equal(item.scope, 'tenant');
    assert.equal(item.requiresEnvironment, true);
    assert.equal(item.entitlementCode, 'module.network.devices');
    assert.deepEqual(item.permissions, [`tenant.network.${resource}.read`]);
  }
  for (const resource of ['catalog-vendors', 'catalog-models']) {
    const item = network.children.find((item) => item.id === `network/${resource}`);
    assert.equal(item.masterRoute, `/system/network/${resource}`);
    assert.equal(item.scope, 'master');
    assert.deepEqual(item.permissions, ['platform.network.manage']);
  }
  const denied = visibleNavigation([network], {
    permitted: () => true,
    entitled: () => false,
    context: (i) => i.scope === 'tenant',
  });
  assert.deepEqual(denied, []);
});

test('aliases are exact and never broaden unrelated Network or ISP rights', () => {
  for (const resource of ['vendors', 'vendor-models'])
    for (const action of ['read', 'write', 'delete']) {
      assert.deepEqual(networkCatalogPermissionAliases(`tenant.network.${resource}.${action}`), [
        `tenant.isp.${resource}.${action}`,
        'platform.master.access',
      ]);
    }
  assert.deepEqual(networkCatalogPermissionAliases('platform.network.manage'), [
    'platform.isp.manage',
    'platform.master.access',
  ]);
  for (const permission of [
    'tenant.network.devices.write',
    'tenant.network.vendors.*',
    'tenant.network.vendors.read.extra',
    'tenant.isp.vendors.read',
  ])
    assert.deepEqual(networkCatalogPermissionAliases(permission), []);
});

test('legacy routes redirect and canonical routes retain existing page components and permission guards', () => {
  const { source, found } = expressions('src/app/app.routes.ts', ts.isObjectLiteralExpression);
  const routes = found.filter((node) =>
    node.properties.some((p) => p.name?.getText(source) === 'path'),
  );
  const value = (node, key) =>
    node.properties.find((p) => p.name?.getText(source) === key)?.initializer;
  for (const [legacy, canonical] of [
    ['isp/vendor', 'network/vendors'],
    ['isp/vendor-model', 'network/vendor-models'],
    ['isp/vendor/registry', 'network/vendors'],
    ['isp/vendor/model', 'network/vendor-models'],
    ['isp/catalog-vendors', 'system/network/catalog-vendors'],
    ['isp/catalog-models', 'system/network/catalog-models'],
  ]) {
    const route = routes.find((r) => value(r, 'path')?.text === legacy);
    assert.equal(value(route, 'redirectTo').expression.text, 'networkCatalogRedirect');
    assert.equal(value(route, 'redirectTo').arguments[0].text, `/${canonical}`);
    assert.equal(value(route, 'pathMatch').text, 'full');
  }
  for (const path of [
    'network/vendors',
    'network/vendor-models',
    'network/catalog-vendors',
    'network/catalog-models',
  ]) {
    const route = routes.find((r) => value(r, 'path')?.text === path);
    assert.match(value(route, 'loadComponent').getText(source), /pages\/isp\//);
    assert.match(value(route, 'canActivate').getText(source), /permissionGuard/);
  }
});

test('unchanged local, global, inactive and legacy selections omit every catalog key', () => {
  assert.deepEqual(deviceCatalogPayload({}, false, null), {});
  assert.deepEqual(
    deviceCatalogPayload({ vendorUUID: '', vendorModelUUID: '' }, false, {
      IspCatalogVendorIcvUUID: 'global',
      IspCatalogModelIcmUUID: 'model',
    }),
    {},
  );
  assert.deepEqual(
    deviceCatalogPayload({ vendorUUID: 'local', vendorModelUUID: 'model' }, false, {
      IspVendorIveUUID: 'local',
      IspVendorModelIvmUUID: 'model',
      VendorStatus: 0,
    }),
    {},
  );
  assert.deepEqual(
    deviceCatalogPayload({ catalogVendorUUID: 'global', catalogModelUUID: 'model' }, true, {
      IspCatalogVendorIcvUUID: 'global',
      IspCatalogModelIcmUUID: 'model',
    }),
    {},
  );
});

test('changing or clearing a pair explicitly clears its opposite without changing the driver', () => {
  assert.deepEqual(
    deviceCatalogPayload(
      { vendorUUID: 'local', vendorModelUUID: 'model', vendorType: 'driver' },
      false,
      null,
    ),
    {
      catalogVendorUUID: null,
      catalogModelUUID: null,
      vendorUUID: 'local',
      vendorModelUUID: 'model',
    },
  );
  assert.deepEqual(
    deviceCatalogPayload({ catalogVendorUUID: 'global', catalogModelUUID: 'model' }, true, null),
    {
      catalogVendorUUID: 'global',
      catalogModelUUID: 'model',
      vendorUUID: null,
      vendorModelUUID: null,
    },
  );
  assert.deepEqual(
    deviceCatalogPayload({ vendorUUID: '', vendorModelUUID: null }, false, {
      IspVendorIveUUID: 'old',
      IspVendorModelIvmUUID: 'old-model',
    }),
    { catalogVendorUUID: null, catalogModelUUID: null, vendorUUID: null, vendorModelUUID: null },
  );
});

test('device pickers are searched, parent-scoped, active-only and use canonical quick-create', () => {
  for (const platform of [false, true]) {
    const [vendor, model] = deviceCatalogFields(platform);
    const prefix = platform ? 'system/network/catalog-' : 'network/';
    for (const field of [vendor, model]) {
      assert.equal(field.type, 'search-select');
      assert.ok(field.remoteLookup.endpoint.startsWith(prefix));
      assert.match(field.remoteLookup.endpoint, /status=1/);
      assert.equal(field.quickCreate.routeData.scope, platform ? 'master' : 'tenant');
      assert.ok(field.quickCreate.permission);
    }
    assert.deepEqual(
      model.remoteLookup.parameters,
      platform ? { vendorUUID: vendor.key } : { vendorUUID: vendor.key, vendorOrigin: vendor.key },
    );
    assert.equal(model.quickCreate.enabled({ values: {} }), false);
    assert.deepEqual(model.quickCreate.initialValues({ values: { [vendor.key]: 'parent' } }), {
      vendorUUID: 'parent',
      ...(!platform ? { type: 'ROUTER' } : {}),
    });
    const key = platform ? 'IcmType' : 'EquipmentModelType';
    for (const type of ACTIVE_MODEL_TYPES)
      assert.equal(model.remoteLookup.accept({ [key]: type }), true);
    for (const type of ['OPTICAL_CABLE', 'UTP_CABLE', 'SPLITTER', 'unknown'])
      assert.equal(model.remoteLookup.accept({ [key]: type }), false);
  }
});

test('both canonical model forms retain original passive types and append the four active types', () => {
  for (const folder of ['vendor-model', 'catalog-models']) {
    const { source, found } = expressions(
      `src/app/pages/isp/${folder}/${folder}.ts`,
      (n) => ts.isVariableDeclaration(n) && n.name.getText() === 'modelTypes',
    );
    const options = evaluate(found[0].initializer, source);
    assert.deepEqual(
      options.map((o) => o.value),
      [
        'OLT',
        'ONU',
        'NAS',
        'CPE',
        'OPTICAL_CABLE',
        'UTP_CABLE',
        'SPLITTER',
        'ROUTER',
        'SWITCH',
        'FIREWALL',
        'AP',
      ],
    );
    for (const lang of ['pt-BR', 'en-US', 'es-ES']) {
      const dictionary = JSON.parse(read(`public/i18n/${lang}.json`));
      for (const option of options) assert.ok(dictionary[option.label]);
    }
  }
});

test('display uses selected names and retains legacy fallback', () => {
  assert.equal(
    deviceVendorLabel({ IveName: 'Local', IcvName: 'Global', NwdVendorType: 'adapter' }),
    'Local',
  );
  assert.equal(deviceVendorLabel({ IcvName: 'Global', NwdVendorType: 'adapter' }), 'Global');
  assert.equal(deviceVendorLabel({ NwdVendorType: 'adapter' }), 'adapter');
  assert.equal(
    deviceModelLabel({ IvmName: 'Local', IcmName: 'Global', NwdModel: 'legacy' }),
    'Local',
  );
  assert.equal(deviceModelLabel({ IcmName: 'Global', NwdModel: 'legacy' }), 'Global');
  assert.equal(deviceModelLabel({ NwdModel: 'legacy' }), 'legacy');
});

test('effective permission checks grant canonical or exact legacy rights, never an unrelated action', () => {
  const { source, found } = expressions(
    'src/app/core/guards/permission.guard.ts',
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === 'hasEffectivePermission',
  );
  const compiled = ts.transpile(found[0].getText(source).replace(/^export /, ''), {
    target: ts.ScriptTarget.ES2022,
  });
  const hasPermission = Function(
    'networkCatalogPermissionAliases',
    `${compiled}; return hasEffectivePermission;`,
  )(networkCatalogPermissionAliases);
  for (const resource of ['vendors', 'vendor-models']) {
    for (const action of ['read', 'write', 'delete']) {
      const required = `tenant.network.${resource}.${action}`;
      assert.equal(hasPermission([required], required), true);
      assert.equal(hasPermission([`tenant.isp.${resource}.${action}`], required), true);
      assert.equal(hasPermission([], required), false);
      assert.equal(hasPermission(['tenant.isp.settings.read'], required), false);
    }
    assert.equal(
      hasPermission([`tenant.isp.${resource}.read`], `tenant.network.${resource}.write`),
      false,
    );
  }
  for (const grant of ['platform.network.manage', 'platform.isp.manage', 'platform.master.access'])
    assert.equal(hasPermission([grant], 'platform.network.manage'), true);
  assert.equal(hasPermission(['tenant.network.vendors.write'], 'platform.network.manage'), false);
});

test('ONU and CPE classes are additive and the ISP bridge retains NAS and OLT filters', () => {
  const { source, found } = expressions(
    'src/app/pages/network/network-options.ts',
    (n) => ts.isVariableDeclaration(n) && n.name.getText() === 'DEVICE_CLASS_OPTIONS',
  );
  const classes = evaluate(found[0].initializer, source, {
    enumOptions: (_prefix, values) => values,
  });
  assert.deepEqual(classes, [
    'router',
    'switch',
    'olt',
    'firewall',
    'server',
    'hypervisor',
    'ap',
    'other',
    'onu',
    'cpe',
  ]);
  const bridge = read('src/app/pages/network/network-isp-bridge.ts');
  assert.match(bridge, /network\/vendor-models\?type=\$\{type\}&status=1/);
  assert.match(bridge, /authenticationNasUUID/);
  assert.match(bridge, /'NAS'/);
  assert.match(bridge, /'OLT'/);
});

function sourceFunction(path, name, bindings = {}) {
  const { source, found } = expressions(
    path,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === name,
  );
  const js = ts.transpile(found[0].getText(source).replace(/^export /, ''), {
    target: ts.ScriptTarget.ES2022,
  });
  return Function(...Object.keys(bindings), `${js}; return ${name};`)(...Object.values(bindings));
}

test('effective catalog permissions accept selected-tenant master and legacy wildcards only within catalog rights', () => {
  const effective = sourceFunction(
    'src/app/core/guards/permission.guard.ts',
    'hasEffectivePermission',
    {
      networkCatalogPermissionAliases,
    },
  );
  for (const resource of ['vendors', 'vendor-models']) {
    for (const action of ['read', 'write', 'delete']) {
      const required = `tenant.network.${resource}.${action}`;
      for (const grant of [
        'platform.master.access',
        'tenant.isp.*',
        `tenant.isp.${resource}.*`,
        required,
      ])
        assert.equal(effective([grant], required), true);
      assert.equal(effective(['tenant.network.devices.write'], required), false);
    }
  }
  assert.equal(effective(['platform.master.access'], 'tenant.network.devices.write'), false);
  assert.equal(
    effective(['tenant.isp.vendors.write'], 'tenant.network.vendor-models.write'),
    false,
  );
  const selectedTenantMenu = visibleNavigation([network], {
    permitted: (item) =>
      (item.permissions ?? []).every((p) => effective(['platform.master.access'], p)),
    entitled: () => true,
    context: (item) => item.scope === 'tenant',
  });
  assert.ok(selectedTenantMenu[0].children.some((item) => item.id === 'network/vendors'));
});

test('compatibility redirect delegates query arrays and fragment intact to Router UrlTree', () => {
  const calls = [];
  const router = {
    createUrlTree: (...args) => {
      calls.push(args);
      return { tree: args };
    },
  };
  const redirect = sourceFunction(
    'src/app/core/navigation/network-catalog-redirect.ts',
    'networkCatalogRedirect',
    {
      inject: () => router,
      Router: Symbol('Router'),
    },
  );
  const queryParams = { search: 'Acme & Sons', tag: ['one', 'two'] };
  const tree = redirect('/network/vendors')({ queryParams, fragment: 'selected' });
  assert.deepEqual(calls, [[['/network/vendors'], { queryParams, fragment: 'selected' }]]);
  assert.deepEqual(tree.tree, calls[0]);
  redirect('/network/vendors')({ queryParams: {}, fragment: null });
  assert.deepEqual(calls[1], [['/network/vendors'], { queryParams: {}, fragment: undefined }]);
});

test('real lookup loader retains pagination before model filtering, cache, previous and search reset', async () => {
  const path = 'src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts';
  const source = parse(path);
  const methods = [
    'remoteLookupUrl',
    'remoteLookupItems',
    'remoteHasNext',
    'remoteHasPrevious',
    'remotePageChanged',
    'remoteSearchChanged',
  ];
  const selected = [];
  let loader;
  function visit(node) {
    if (ts.isMethodDeclaration(node) && methods.includes(node.name.getText(source)))
      selected.push(node.getText(source).replace(/^private /, ''));
    if (ts.isPropertyDeclaration(node) && node.name.getText(source) === 'remoteLookups')
      loader = node.initializer.arguments[0].properties.find(
        (p) => p.name?.getText(source) === 'loader',
      ).initializer;
    ts.forEachChild(node, visit);
  }
  visit(source);
  const js = ts.transpile(
    `class Harness { ${selected.join('\n')} loader = ${loader.getText(source)}; }`,
    { target: ts.ScriptTarget.ES2022 },
  );
  const Harness = Function(`${js}; return Harness;`)();
  const harness = new Harness();
  let queries = {},
    page = {},
    requests = 0;
  harness.remoteQueries = Object.assign(() => queries, {
    update: (fn) => {
      queries = fn(queries);
    },
  });
  harness.remoteLookups = { value: () => page };
  harness.remoteLookupCache = new Map();
  const model = deviceCatalogFields(false)[1];
  const first = Array.from({ length: 50 }, (_, i) => ({
    EquipmentModelUUID: String(i),
    EquipmentModelType: i === 0 ? 'SPLITTER' : 'ROUTER',
  }));
  harness.api = {
    get: async (url) => {
      requests++;
      const query = new URL(url, 'https://example.invalid').searchParams;
      assert.equal(query.get('vendorUUID'), 'vendor');
      return {
        data: {
          items: query.get('search')
            ? [{ EquipmentModelUUID: 'searched', EquipmentModelType: 'SWITCH' }]
            : query.get('offset') === '50'
              ? [{ EquipmentModelUUID: 'later', EquipmentModelType: 'AP' }]
              : first,
        },
      };
    },
  };
  const load = async () => {
    page = await harness.loader({
      params: {
        fields: [model],
        queries,
        boundParameters: JSON.stringify({
          [model.key]: { ready: true, query: 'vendorUUID=vendor' },
        }),
      },
    });
  };
  await load();
  assert.equal(page[model.key].items.length, 49);
  assert.equal(harness.remoteHasNext(model), true);
  await load();
  assert.equal(requests, 1);
  assert.equal(harness.remoteHasNext(model), true);
  harness.remotePageChanged(model, 1);
  await load();
  assert.equal(page[model.key].items[0].EquipmentModelUUID, 'later');
  assert.equal(harness.remoteHasNext(model), false);
  assert.equal(harness.remoteHasPrevious(model), true);
  harness.remotePageChanged(model, -1);
  await load();
  assert.equal(harness.remoteHasPrevious(model), false);
  harness.remotePageChanged(model, 1);
  harness.remoteSearchChanged(model, 'switch');
  assert.deepEqual(queries[model.key], { search: 'switch', offset: 0 });
  await load();
  assert.equal(page[model.key].items[0].EquipmentModelUUID, 'searched');
  assert.equal(harness.remoteHasNext(model), false);
  page = { [model.key]: { items: first, error: false } };
  assert.equal(harness.remoteHasNext(model), true);
});

test('unified picks map exclusively to catalog or tenant pairs and preserve existing hidden links', () => {
  const system = { IspCatalogVendorIcvUUID: 'vendor', IspCatalogModelIcmUUID: 'model' };
  const tenant = { IspVendorIveUUID: 'vendor', IspVendorModelIvmUUID: 'model' };
  const empty = {
    catalogVendorUUID: null,
    catalogModelUUID: null,
    vendorUUID: null,
    vendorModelUUID: null,
  };
  const systemValues = { equipmentVendor: 'system:vendor', equipmentModel: 'system:model' };
  const tenantValues = { equipmentVendor: 'vendor', equipmentModel: 'model' };
  assert.deepEqual(deviceCatalogPayload(systemValues, false, null), {
    ...empty,
    catalogVendorUUID: 'vendor',
    catalogModelUUID: 'model',
  });
  assert.deepEqual(deviceCatalogPayload(tenantValues, false, system), {
    ...empty,
    vendorUUID: 'vendor',
    vendorModelUUID: 'model',
  });
  assert.deepEqual(deviceCatalogPayload(systemValues, false, tenant), {
    ...empty,
    catalogVendorUUID: 'vendor',
    catalogModelUUID: 'model',
  });
  for (const [row, values] of [
    [system, systemValues],
    [tenant, tenantValues],
  ]) {
    assert.deepEqual(deviceCatalogPayload(values, false, { ...row, EquipmentVendorHidden: 1 }), {});
    assert.deepEqual(
      deviceCatalogPayload({ equipmentVendor: '', equipmentModel: '' }, false, row),
      empty,
    );
    const fields = deviceCatalogFields(false);
    assert.equal(fields[0].fromRecord(null, row), values.equipmentVendor);
    assert.equal(fields[1].fromRecord(null, row), values.equipmentModel);
  }
  assert.deepEqual(
    deviceCatalogPayload(
      { equipmentVendor: 'created', equipmentModel: 'new-model' },
      false,
      system,
    ),
    { ...empty, vendorUUID: 'created', vendorModelUUID: 'new-model' },
  );
  assert.deepEqual(
    deviceCatalogPayload(
      { equipmentVendor: 'system:vendor', equipmentModel: 'tenant:model' },
      false,
      null,
    ),
    { ...empty, catalogVendorUUID: 'vendor' },
  );
});

test('unified lookups bind both vendor identity and origin, translate markers and keep tenant quick-create', () => {
  const [vendor, model] = deviceCatalogFields(false);
  assert.equal(vendor.remoteLookup.endpoint, 'network/equipment-vendors?status=1');
  assert.equal(model.remoteLookup.endpoint, 'network/equipment-models?status=1');
  for (const origin of ['system', 'tenant']) {
    const values = { equipmentVendor: `${origin}:parent` };
    const bound = remoteLookupParameters(
      model.remoteLookup.parameters,
      values,
      model.remoteLookup.parameterValue,
    );
    assert.equal(bound.ready, true);
    assert.equal(bound.query, `vendorUUID=parent&vendorOrigin=${origin}`);
    assert.equal(model.quickCreate.enabled({ values }), origin === 'tenant');
    const row = {
      EquipmentVendorUUID: 'id',
      EquipmentVendorOrigin: origin,
      EquipmentVendorName: 'Name',
    };
    assert.equal(
      vendor.remoteLookup.mapItem(row).EquipmentSelection,
      origin === 'system' ? 'system:id' : 'id',
    );
    assert.equal(
      vendor.remoteLookup.description(row, (key) => key),
      origin === 'system' ? 'network.equipment.system' : '',
    );
  }
  assert.equal(
    remoteLookupParameters(model.remoteLookup.parameters, {}, model.remoteLookup.parameterValue)
      .ready,
    false,
  );
  assert.equal(
    remoteLookupParameters(
      model.remoteLookup.parameters,
      { equipmentVendor: 'created' },
      model.remoteLookup.parameterValue,
    ).query,
    'vendorUUID=created&vendorOrigin=tenant',
  );
  assert.equal(vendor.remoteLookup.selectedLabel({ IcvName: 'Current hidden' }), 'Current hidden');
});

function equipmentConfig(kind) {
  const folder = kind === 'Vendor' ? 'vendor' : 'vendor-model';
  const { source, found } = expressions(
    `src/app/pages/isp/${folder}/${folder}.ts`,
    (node) => ts.isVariableDeclaration(node) && node.name.getText() === 'config',
  );
  return evaluate(found[0].initializer, source, {
    defineCrud: (value) => value,
    equipmentEndpoint,
    equipmentColumns,
    equipmentSort,
    isTenantEquipment,
    quickCreateFor: (key) => registryEntries.get(key),
    modelTypes: [],
  });
}

test('unified list preserves lifecycle UUID/revision and protects system rows from every mutation', async () => {
  for (const kind of ['Vendor', 'Model']) {
    const config = equipmentConfig(kind);
    const raw = {
      [`Equipment${kind}UUID`]: 'id',
      [`Equipment${kind}Name`]: 'Name',
      [`Equipment${kind}Revision`]: 8,
      [`Equipment${kind}Origin`]: 'system',
      [`Equipment${kind}Hidden`]: 0,
    };
    const system = equipmentRow(kind, raw);
    const tenant = equipmentRow(kind, { ...raw, [`Equipment${kind}Origin`]: 'tenant' });
    assert.equal(config.endpoint, kind === 'Vendor' ? 'network/vendors' : 'network/vendor-models');
    assert.equal(config.listUrl, equipmentEndpoint(kind));
    assert.equal(config.listQuery.includeHidden, '1');
    assert.equal(config.serverSideFiltering, true);
    assert.equal(config.serverSidePagination, true);
    assert.equal(config.serverSideSorting, true);
    for (const predicate of [config.canEditRow, config.canDeleteRow, config.canSelectRow]) {
      assert.equal(predicate(system), false);
      assert.equal(predicate(tenant), true);
      assert.equal(predicate({}), false);
    }
    assert.equal(tenant[config.uuidField], 'id');
    assert.deepEqual(config.deletePayload(tenant), { revision: 8 });
    assert.deepEqual(config.bulkDeletePayload([tenant]), { revisions: { id: 8 } });
    assert.deepEqual(config.sortQuery(`Equipment${kind}Origin`, 'desc'), {
      sort: 'origin',
      sortDirection: 'desc',
    });
    const views = [];
    const actions = equipmentActions(kind, true, (row) => views.push(row));
    assert.ok(actions.every((action) => !action.visible(tenant)));
    actions[0].run(system);
    assert.deepEqual(views, [system]);
    assert.equal(equipmentDetails(kind, system).details[0].value, 'Name');
    const hide = actions.find((action) => action.key === 'hide');
    const show = actions.find((action) => action.key === 'show');
    assert.equal(hide.visible(system), true);
    assert.equal(show.visible(system), false);
    assert.equal(show.visible({ ...system, [`Equipment${kind}Hidden`]: 1 }), true);
    assert.equal(hide.request.method, 'put');
    assert.equal(hide.request.endpoint(system), `${config.listUrl}/id/visibility`);
    assert.deepEqual(hide.request.body(system), { hidden: true });
    assert.deepEqual(show.request.body(system), { hidden: false });
    assert.ok(
      equipmentActions(kind, false, () => {})
        .filter((action) => action.request)
        .every((action) => !action.visible(system)),
    );
  }
});

function methodHarness(path, className, methods, bindings = {}) {
  const { source, found } = expressions(
    path,
    (node) => ts.isClassDeclaration(node) && node.name?.text === className,
  );
  const members = found[0].members.filter(
    (node) => ts.isMethodDeclaration(node) && methods.includes(node.name.getText(source)),
  );
  const js = ts.transpile(
    `class Harness { ${members.map((node) => node.getText(source).replace(/\b(protected|private|override)\s+/g, '')).join('\n')} }`,
    { target: ts.ScriptTarget.ES2022 },
  );
  return Function(...Object.keys(bindings), `${js}; return Harness;`)(...Object.values(bindings));
}

test('shared list loader keeps projection URL, global sort, search, pagination and total', async () => {
  const Harness = methodHarness(
    'src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts',
    'ConfigurableCrudPageBase',
    ['listEndpoint', 'fetchItems'],
  );
  const h = new Harness();
  h.config = equipmentConfig('Vendor');
  h.listRequestGeneration = 0;
  h.destroyRef = { destroyed: false };
  h.parameters = { contextKey: () => 'tenant' };
  h.serverSidePagination = () => true;
  h.statusFilterEnabled = () => true;
  h.listFilters = () => [];
  let total;
  h.serverTotal = {
    set: (value) => {
      total = value;
    },
  };
  h.api = {
    get: async (url) => {
      const parsed = new URL(url, 'https://example.invalid');
      assert.equal(parsed.pathname, '/network/equipment-vendors');
      assert.deepEqual(Object.fromEntries(parsed.searchParams), {
        limit: '5',
        offset: '10',
        sort: 'origin',
        sortDirection: 'desc',
        search: 'Acme',
        status: '1',
        includeHidden: '1',
      });
      return { data: { items: [{ EquipmentVendorUUID: 'id' }], total: 33 } };
    },
  };
  assert.deepEqual(
    await h.fetchItems({
      limit: 5,
      offset: 10,
      sortBy: 'EquipmentVendorOrigin',
      sortDirection: 'desc',
      search: 'Acme',
      status: 1,
      extra: {},
    }),
    [{ EquipmentVendorUUID: 'id' }],
  );
  assert.equal(total, 33);
  h.config = { endpoint: 'unchanged' };
  assert.equal(h.listEndpoint(), 'unchanged');
});

test('shared individual and select-all paths cannot select system rows', () => {
  const Harness = methodHarness(
    'src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts',
    'ConfigurableCrudPageBase',
    ['canSelectRow', 'toggleRow', 'toggleVisibleRows'],
  );
  const h = new Harness();
  h.config = equipmentConfig('Vendor');
  const system = { VendorUUID: 'system', EquipmentVendorOrigin: 'system' };
  const tenant = { VendorUUID: 'tenant', EquipmentVendorOrigin: 'tenant' };
  let selected = new Set();
  h.selectedUUIDs = Object.assign(() => selected, {
    set: (value) => {
      selected = value;
    },
  });
  h.visibleRows = () => [system, tenant];
  h.recordUUID = (row) => row.VendorUUID;
  h.toggleRow(system, true);
  assert.equal(selected.size, 0);
  h.toggleVisibleRows(true);
  assert.deepEqual([...selected], ['tenant']);
  h.toggleVisibleRows(false);
  assert.equal(selected.size, 0);
  h.config = {};
  h.toggleVisibleRows(true);
  assert.deepEqual([...selected], ['system', 'tenant']);
});

test('tenant forms read canonical item before edit and system rows never request tenant detail', async () => {
  for (const kind of ['Vendor', 'Model']) {
    const folder = kind === 'Vendor' ? 'vendor' : 'vendor-model';
    const className = kind === 'Vendor' ? 'IspVendorPage' : 'IspVendorModelPage';
    const path = `src/app/pages/isp/${folder}/${folder}.ts`;
    const { source, found } = expressions(
      path,
      (node) => ts.isClassDeclaration(node) && node.name?.text === className,
    );
    // startEdit stays void (base contract) and delegates to the async loader under test.
    const methods = found[0].members.filter(
      (node) =>
        ts.isMethodDeclaration(node) &&
        ['startEdit', 'loadForEdit'].includes(node.name.getText(source)),
    );
    assert.equal(methods.length, 2);
    const body = methods
      .map((node) => node.getText(source).replace(/\b(override|private)\s+/g, ''))
      .join('\n');
    const js = ts.transpile(`class Harness extends Base { ${body} }`, {
      target: ts.ScriptTarget.ES2022,
    });
    const opened = [];
    const Harness = Function(
      'Base',
      `${js}; return Harness;`,
    )(
      class {
        startEdit(row) {
          opened.push(row);
        }
      },
    );
    const h = new Harness();
    h.config = equipmentConfig(kind);
    h.canEditRow = h.config.canEditRow;
    h.captureSaveContext = () => () => true;
    h.parameters = { contextKey: () => 'tenant' };
    h.editGeneration = 0;
    const row = equipmentRow(kind, {
      [`Equipment${kind}UUID`]: 'id',
      [`Equipment${kind}Origin`]: 'tenant',
    });
    const canonical = {
      [h.config.uuidField]: 'id',
      notes: 'Preserved',
      SupplierUUID: 'supplier',
      CatalogVendorUUID: 'catalog',
      IveRevision: 9,
    };
    const calls = [];
    h.api = {
      get: async (url) => {
        calls.push(url);
        return { data: { item: canonical } };
      },
    };
    await h.loadForEdit({ ...row, [`Equipment${kind}Origin`]: 'system' });
    assert.deepEqual(calls, []);
    await h.loadForEdit(row);
    assert.deepEqual(calls, [`${h.config.endpoint}/id`]);
    assert.deepEqual(opened, [{ ...canonical, [`Equipment${kind}Origin`]: 'tenant' }]);
    h.api.get = async () => {
      throw new Error('Failed');
    };
    await h.loadForEdit(row);
    assert.equal(opened.length, 1);
    h.api.get = async () => {
      h.editGeneration++;
      return { data: { item: canonical } };
    };
    await h.loadForEdit(row);
    assert.equal(opened.length, 1);
  }
});

test('changing a unified vendor clears model selection, search, page and old quick-created options', () => {
  const Harness = methodHarness(
    'src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts',
    'ConfigurableCrudPageBase',
    ['setFieldValue'],
  );
  const h = new Harness();
  const signal = (initial) => {
    let value = initial;
    return Object.assign(() => value, {
      update: (fn) => {
        value = fn(value);
      },
    });
  };
  h.config = { fields: deviceCatalogFields(false) };
  h.formValues = signal({
    equipmentVendor: 'tenant:a',
    equipmentModel: 'tenant:old',
    name: 'Draft',
  });
  h.quickCreatedOptions = signal({ equipmentModel: [{ value: 'old' }] });
  h.remoteQueries = signal({ equipmentModel: { search: 'old', offset: 50 } });
  h.selectedRemoteOptions = new Map([['equipmentModel', { value: 'old' }]]);
  h.remoteLookupCache = new Map([['equipmentModel', {}]]);
  h.fieldOptions = () => [];
  for (const method of [
    'onFieldValueChanged',
    'syncCopyActionsForSource',
    'clearCopyActionsForTarget',
    'refreshFieldError',
  ])
    h[method] = () => {};
  h.setFieldValue('equipmentVendor', 'system:b');
  assert.deepEqual(h.formValues(), {
    equipmentVendor: 'system:b',
    equipmentModel: '',
    name: 'Draft',
  });
  assert.deepEqual(h.quickCreatedOptions().equipmentModel, []);
  assert.deepEqual(h.remoteQueries().equipmentModel, { search: '', offset: 0 });
  assert.equal(h.selectedRemoteOptions.has('equipmentModel'), false);
  assert.equal(h.remoteLookupCache.has('equipmentModel'), false);
});

test('all new catalog UI strings are translated in PT, EN and ES', () => {
  for (const language of ['pt-BR', 'en-US', 'es-ES']) {
    const dictionary = JSON.parse(read(`public/i18n/${language}.json`));
    for (const key of [
      'origin',
      'system',
      'tenant',
      'visibility',
      'hidden',
      'visible',
      'hide',
      'show',
      'visibilitySaved',
      'help',
    ]) {
      assert.ok(dictionary[`network.equipment.${key}`], `${language}: ${key}`);
    }
  }
});

test('device model quick-create stays in the selected tenant vendor and active model types', () => {
  const model = deviceCatalogFields(false)[1];
  assert.equal(model.quickCreate.routeData.activeEquipmentOnly, true);
  assert.deepEqual(model.quickCreate.initialValues({ values: { equipmentVendor: 'tenant:v' } }), {
    vendorUUID: 'v',
    type: 'ROUTER',
  });
  const path = 'src/app/pages/isp/vendor-model/vendor-model.ts';
  const { source, found } = expressions(
    path,
    (node) =>
      ts.isPropertyAssignment(node) &&
      node.name.getText() === 'fields' &&
      ts.isConditionalExpression(node.initializer),
  );
  const config = equipmentConfig('Model');
  const modelTypes = [...ACTIVE_MODEL_TYPES, 'SPLITTER'].map((value) => ({ value }));
  const deviceFields = evaluate(found[0].initializer, source, {
    activeEquipmentOnly: true,
    config,
    modelTypes,
    ACTIVE_MODEL_TYPES,
  });
  assert.equal(deviceFields.find((field) => field.key === 'vendorUUID').disabledWhen({}), true);
  assert.equal(deviceFields.find((field) => field.key === 'status').disabledWhen({}), true);
  assert.deepEqual(
    deviceFields.find((field) => field.key === 'type').options.map((option) => option.value),
    ACTIVE_MODEL_TYPES,
  );
  assert.equal(
    evaluate(found[0].initializer, source, {
      activeEquipmentOnly: false,
      config,
      modelTypes,
      ACTIVE_MODEL_TYPES,
    }),
    config.fields,
  );
});

test('model lifecycle details and EOL chip preserve date-only boundaries', () => {
  const today = new Date(2030, 0, 2, 23, 59);
  assert.equal(equipmentModelEol({ EquipmentModelEndOfSupport: '2030-01-01' }, today), true);
  assert.equal(equipmentModelEol({ EquipmentModelEndOfSupport: '2030-01-02' }, today), false);
  assert.equal(equipmentModelEol({ EquipmentModelEndOfSupport: null }, today), false);
  const past = {
    EquipmentModelEndOfSupport: '2000-01-01',
    EquipmentModelPartNumber: 'P-1',
    IcmDiscoveryAliases: 'one\ntwo',
  };
  const column = equipmentColumns('Model').find((c) => c.id === 'endOfSupport');
  assert.equal(
    column.value(past, (key) => key),
    'network.model.eol',
  );
  assert.equal(
    column.value({ EquipmentModelEndOfSupport: '2999-01-01' }, (key) => key),
    '2999-01-01',
  );
  assert.equal(
    column.value({}, (key) => key),
    '—',
  );
  const details = equipmentDetails('Model', past).details;
  assert.equal(details.find((d) => d.label === 'network.model.partNumber').value, 'P-1');
  assert.equal(details.find((d) => d.label === 'network.model.discoveryAliases').value, 'one\ntwo');
});

test('system model adapter suggestion replaces the create default or its own suggestion only', () => {
  const field = deviceCatalogFields(false)[1];
  const Harness = methodHarness(
    'src/app/shared/crud/configurable-crud/configurable-crud-page-base.ts',
    'ConfigurableCrudPageBase',
    ['fillFromRemoteSelection', 'scalarText'],
  );
  const h = new Harness();
  h.remoteFilledValues = new Map();
  h.config = { initialValues: { vendorType: 'mikrotik_routeros' } };
  let editing = null;
  h.editingRecord = () => editing;
  let values = { vendorType: 'mikrotik_routeros' };
  h.formValues = Object.assign(() => values, {
    update: (fn) => {
      values = fn(values);
    },
  });
  const row = (origin, code) =>
    field.remoteLookup.mapItem({
      EquipmentModelUUID: 'id',
      EquipmentModelOrigin: origin,
      EquipmentModelDefaultVendorType: code,
    });
  let item = row('system', 'huawei_vrp');
  h.remoteLookups = { value: () => ({ equipmentModel: { items: [item] } }) };
  // Create: the form default is automatic, so the model suggestion replaces it.
  h.fillFromRemoteSelection(field, 'system:id');
  assert.equal(values.vendorType, 'huawei_vrp');
  // Another system model replaces the previous automatic suggestion.
  item = row('system', 'juniper_junos');
  h.fillFromRemoteSelection(field, 'system:id');
  assert.equal(values.vendorType, 'juniper_junos');
  // A value the operator chose is never overwritten.
  values.vendorType = 'linux';
  item = row('system', 'huawei_vrp');
  h.fillFromRemoteSelection(field, 'system:id');
  assert.equal(values.vendorType, 'linux');
  // Tenant models and models without a suggestion never fill.
  values.vendorType = '';
  item = row('tenant', 'huawei_vrp');
  h.fillFromRemoteSelection(field, 'id');
  assert.equal(values.vendorType, '');
  item = row('system', null);
  h.fillFromRemoteSelection(field, 'system:id');
  assert.equal(values.vendorType, '');
  // Editing: a stored adapter equal to the create default is the device's own value.
  editing = { NwdUUID: 'x' };
  h.remoteFilledValues = new Map();
  values.vendorType = 'mikrotik_routeros';
  item = row('system', 'huawei_vrp');
  h.fillFromRemoteSelection(field, 'system:id');
  assert.equal(values.vendorType, 'mikrotik_routeros');
});

test('master model lifecycle fields map API reads and write nullable JSON names', () => {
  const path = 'src/app/pages/isp/catalog-models/catalog-models.ts';
  const { source, found } = expressions(
    path,
    (n) => ts.isVariableDeclaration(n) && n.name.getText() === 'config',
  );
  const config = evaluate(found[0].initializer, source, {
    defineCrud: (v) => v,
    ispCatalogListOptions: () => ({}),
    ispCatalogHeadFields: () => [],
    ispCatalogCodeField: () => ({}),
    ispCatalogNotesField: () => ({}),
    ispCatalogPayload: sourceFunction('src/app/pages/isp/catalog-crud.ts', 'ispCatalogPayload'),
    quickCreateFor: () => ({}),
    modelTypes: [],
  });
  const names = [
    'partNumber',
    'defaultVendorType',
    'endOfSale',
    'endOfSupport',
    'discoveryAliases',
  ];
  for (const key of names) {
    assert.equal(
      config.fields.find((f) => f.key === key).source,
      `Icm${key[0].toUpperCase()}${key.slice(1)}`,
    );
    assert.equal(config.payload(config.initialValues, false)[key], null);
  }
  const values = {
    ...config.initialValues,
    partNumber: 'P-1',
    defaultVendorType: 'linux',
    endOfSale: '2030-01-01',
    endOfSupport: '2031-01-01',
    discoveryAliases: 'one\ntwo',
  };
  for (const key of names) assert.equal(config.payload(values, true)[key], values[key]);
  assert.equal(
    config.fields.find((f) => f.key === 'defaultVendorType').remoteLookup.endpoint,
    'system/network/device-types',
  );
  for (const lang of ['pt-BR', 'en-US', 'es-ES']) {
    const dictionary = JSON.parse(read(`public/i18n/${lang}.json`));
    for (const key of [...names, 'discoveryAliasesHelp', 'eol'])
      assert.ok(dictionary[`network.model.${key}`]);
  }
});

test('system model details fetch tenant catalog aliases and discard stale context responses', async () => {
  const opened = [];
  const Harness = methodHarness(
    'src/app/pages/isp/vendor-model/vendor-model.ts',
    'IspVendorModelPage',
    ['showSystemDetails'],
    {
      equipmentDetails,
      openDataViewerDialog: (_dialog, data) => {
        opened.push(data);
        return { ref: { close() {} } };
      },
    },
  );
  const h = new Harness();
  let context = 'first';
  h.parameters = { contextKey: () => context };
  h.captureSaveContext = () => () => true;
  h.api = {
    get: async (url) => {
      assert.equal(url, 'network/catalog-models/model');
      return { data: { item: { IcmUUID: 'model', IcmDiscoveryAliases: 'alias' } } };
    },
  };
  const row = { EquipmentModelUUID: 'model', EquipmentModelOrigin: 'system' };
  const destroyRef = { destroyed: false, onDestroy() {} };
  await h.showSystemDetails(row, {}, destroyRef);
  assert.equal(
    opened[0].details.find((d) => d.label === 'network.model.discoveryAliases').value,
    'alias',
  );
  h.api.get = async () => {
    context = 'second';
    return { data: { item: { IcmUUID: 'model' } } };
  };
  await h.showSystemDetails(row, {}, destroyRef);
  assert.equal(opened.length, 1);
});
