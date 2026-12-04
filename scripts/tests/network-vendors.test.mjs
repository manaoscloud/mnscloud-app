import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import {
  deviceCatalogPayload,
  deviceVendorLabel,
  deviceModelLabel,
  ACTIVE_MODEL_TYPES,
} from '../../src/app/pages/network/network-catalog-selection.ts';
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
const deviceCatalogFields = Function(
  'quickCreateFor',
  'ACTIVE_MODEL_TYPES',
  `${factoryJs}; return deviceCatalogFields;`,
)((key) => registryEntries.get(key), ACTIVE_MODEL_TYPES);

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
    assert.deepEqual(model.remoteLookup.parameters, { vendorUUID: vendor.key });
    assert.equal(model.quickCreate.enabled({ values: {} }), false);
    assert.deepEqual(model.quickCreate.initialValues({ values: { [vendor.key]: 'parent' } }), {
      vendorUUID: 'parent',
    });
    const key = platform ? 'IcmType' : 'VendorModelType';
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
    VendorModelUUID: String(i),
    VendorModelType: i === 0 ? 'SPLITTER' : 'ROUTER',
  }));
  harness.api = {
    get: async (url) => {
      requests++;
      const query = new URL(url, 'https://example.invalid').searchParams;
      assert.equal(query.get('vendorUUID'), 'vendor');
      return {
        data: {
          items: query.get('search')
            ? [{ VendorModelUUID: 'searched', VendorModelType: 'SWITCH' }]
            : query.get('offset') === '50'
              ? [{ VendorModelUUID: 'later', VendorModelType: 'AP' }]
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
  assert.equal(page[model.key].items[0].VendorModelUUID, 'later');
  assert.equal(harness.remoteHasNext(model), false);
  assert.equal(harness.remoteHasPrevious(model), true);
  harness.remotePageChanged(model, -1);
  await load();
  assert.equal(harness.remoteHasPrevious(model), false);
  harness.remotePageChanged(model, 1);
  harness.remoteSearchChanged(model, 'switch');
  assert.deepEqual(queries[model.key], { search: 'switch', offset: 0 });
  await load();
  assert.equal(page[model.key].items[0].VendorModelUUID, 'searched');
  assert.equal(harness.remoteHasNext(model), false);
  page = { [model.key]: { items: first, error: false } };
  assert.equal(harness.remoteHasNext(model), true);
});
