import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV_ITEMS } from '../../src/app/layout/navigation/nav-registry.ts';
import { visibleNavigation } from '../../src/app/layout/navigation/nav-visibility.ts';

const group = NAV_ITEMS.find((item) => item.id === 'conversations');
const usage = group.children.find((item) => item.id === 'conversations/usage');
const permission = 'tenant.conversations.usage.read';
function projected(permitted, entitled, tenant = true) {
  return visibleNavigation([group], {
    permitted: (item) => !item.permissions?.includes(permission) || permitted,
    entitled: (code) => entitled && code === 'module.conversations.*',
    context: (item) => item.scope === 'tenant' && tenant,
  })
    .flatMap((item) => item.children ?? [])
    .some((item) => item.id === usage.id);
}
test('usage is after quick replies with its own permission and inherited tenant entitlement', () => {
  assert.equal(
    group.children.indexOf(usage),
    group.children.findIndex((item) => item.id === 'conversations/quick-replies') + 1,
  );
  assert.deepEqual(usage.permissions, [permission]);
  assert.equal(usage.route, '/conversations/usage');
  assert.equal(usage.category, 'reports');
  assert.equal(projected(true, true), true);
  assert.equal(projected(false, true), false);
  assert.equal(projected(true, false), false);
  assert.equal(projected(true, true, false), false);
});
test('every usage string is translated in all three locales', () => {
  const dictionaries = ['en-US', 'pt-BR', 'es-ES'].map((locale) =>
    JSON.parse(readFileSync(new URL(`../../public/i18n/${locale}.json`, import.meta.url), 'utf8')),
  );
  const keys = Object.keys(dictionaries[0]).filter(
    (key) => key.startsWith('conversationUsage.') || key === 'nav.conversations.usage',
  );
  for (const dictionary of dictionaries)
    for (const key of keys) assert.ok(dictionary[key]?.trim(), key);
  assert.deepEqual(
    dictionaries.map((dictionary) => dictionary['nav.conversations.usage']),
    ['Usage', 'Consumo', 'Consumo'],
  );
});
