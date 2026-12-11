# K2 App worker evidence

Implemented `/conversations/usage`: twelve UTC month options, remote searchable/paginated
account filter, seven API totals, account/channel usage and member snapshot global tables,
empty/error states, and PT/EN/ES translations. No billing writes or portal entry.
Channel labels reuse `CHANNEL_KINDS`; connections and usage share `channelKindIcon`.
Requests have a 30-second timeout. Angular resources discard superseded responses and
track actor, authentication generation and selected tenant; selected account does not
survive a context change.

## Menu checklist

- Owned: monthly usage analysis. Consumed: canonical Conversations account lookup.
- Before: Inbox, Connections, ERP integrations, ERP calls, Quick replies, Accounts.
- After: same tree plus Usage immediately after Quick replies in registry order,
  category `reports`. No existing route, id, category or quoted path changes.
- Effective scope: tenant; inherited entitlement `module.conversations.*`;
  permission `tenant.conversations.usage.read`; parent requires environment.
- Route has `permissionGuard`; menu uses the existing sibling permission mechanism.
- New nav key in all three locales; public App catalog regenerated.
- No dashboard provider order change: existing module stays in its position.
- Node tests cover permission, entitlement and tenant-context visibility, placement and
  translations. Authenticated DEV PT/EN/ES desktop expanded/compact and mobile visual
  verification remains with the lead's delivery.

## Local verification

The worktree has no node_modules. Validation used an isolated `/tmp` source copy and a
read-only dependency link to the existing primary checkout's installed dependencies;
no dependency files were created or changed in this repository.

Passed: `npm run typecheck`; strict Angular baseline for new page/service/template;
`check:nav`, `check:menus`, `check:tables`, `check:crud:inventory`,
`check:page-descriptions`, `check:dashboard`, `check:app-catalog`, content-page validator;
connections CRUD template/i18n/layout/FK validators; two Node tests in
`scripts/tests/conversations-usage.test.mjs` (registered in verify:changed).
Changed source files were formatted with cached Prettier; `git diff --check` passed.

The six Jasmine specs compiled successfully through `npm test -- --watch=false
--include='src/app/pages/conversations/usage/*.spec.ts' --karma-config=karma.dashboard.cjs`,
but could not execute: sandbox denied Karma binding port 9876 (`listen EPERM`).
`npm run verify:changed -- origin/main HEAD` was denied spawning its read-only Git
subprocess (`spawnSync git EPERM`). Escalation requests for both commands were rejected
(`approval request failed`). The lead must run these gates outside the worker sandbox;
verify:changed must include the worker changes after the orchestrator's commit.
No production build, commit, push, PR, operations script, SSH or deployment was run.
