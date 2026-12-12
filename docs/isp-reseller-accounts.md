# ISP reseller accounts — App handoff

## Local implementation

- Route `/resale/accounts/isp` (tab of Revenda), scaffolded with `scripts/create-crud.mjs`, uses the shared resale CRUD.
- Account fields follow the API route contract: immutable customer workspace, name, notes, status,
  SCM authorization, headquarters IBGE code, provider brand (name, HTTPS logo URL and `#RRGGBB`
  primary color), exact string revision. Portal changes use PUT with a
  boolean; operator assignment uses POST; member lists use the paginated shared table.
- The shared selector covers plans, subscriptions, pools, fixed IPs, CGNAT, settings, legal records
  and Anatel. Nested forms inherit the captured client. Account changes reload the same URL with
  its explicit query parameter; the account is not persisted as a global header.
- Subscriber lookup and canonical quick-create carry the account header. API/DB resolve the
  workspace and enforce membership and FK isolation.
- Network site/device ISP-link forms require an existing account. No account quick-create.

## Menu-change checklist

Before: ISP → registry entries → reports → settings → resale / Subscriptions.
After: same tree, with Accounts before Subscriptions in resale. Existing routes are unchanged.

The new entry has tenant scope, inherited `module.isp.*`, permission
`tenant.isp.accounts.read`, and inherited `requiresEnvironment: true`. The route also has the
permission guard. There is no master-only entry. Accounts remain owned by ISP; Registry
workspaces and Network infrastructure retain their canonical locations. No dashboard provider
moves and no existing notification, help video or bookmark route changes. Category labels are
presentation groups; the catalog path is `ISP › Contas`.

PT/EN/ES labels and the generated `public/app-catalog.json` are included. No existing quoted menu
path changes. The new catalog entry supplies account field help to the support assistant.
Remote knowledge-article inspection, DEV identity/entitlement matrix and responsive browser
verification are reserved for the lead: this worker was explicitly restricted to local calls.
No external file change is required by this implementation.

## Help article draft (pt-BR)

Abra **ISP › Revenda › Contas** para criar uma conta no espaço de trabalho de um cliente.
O espaço define o proprietário e não pode mudar depois da criação. A conta interna representa o
próprio provedor e não pode ser suspensa nem excluída. Os campos de autorização SCM e código IBGE
identificam o provedor para os dados regulatórios. A identidade visual opcional (nome, URL HTTPS do
logo e cor primária em `#RRGGBB`) é aplicada no portal do assinante; campos vazios mantêm o fallback
do provedor.

Use **Vincular operador** para atribuir acesso à conta. O operador também precisa das permissões
ISP correspondentes. A ação de publicação controla a presença da conta no portal.

Nas telas ISP, selecione a conta antes de criar planos, assinaturas ou recursos de rede. A troca
reabre a página; conclua ou cancele alterações antes de trocar. O assinante deve pertencer ao
espaço da conta; o cadastro rápido de cliente usa esse mesmo espaço. Em formulários de edição,
a conta permanece fixa. Ao vincular um local ou equipamento da Rede ao ISP, selecione a conta
que será proprietária do recurso ISP.

## Validation

Local TypeScript and the three API scope specifications pass using the existing dependency
installation in an isolated `/tmp` mirror (the task worktree has no `node_modules`). The API tests
exercise simultaneous accounts, endpoint allowlisting, subscriber creation, separate idempotency
keys, invalid UUIDs, and stale tenant/session clients. No remote API call is made.
Menu, catalog, CRUD template/layout/i18n/FK/fields/inventory, dialog-report, global-table,
page-description, required-field, tenant-scope and content-page validators are run locally.

The strict Angular baseline and 46 validator regression tests also pass. The aggregate
`npm run verify:changed -- origin/main HEAD` cannot spawn Git in this worker (`EPERM`); the
relevant validators were executed individually instead. No production build, remote call, commit
or delivery command was run. Live DEV/browser acceptance remains with the lead.

All six changed Angular templates pass syntax parsing. An optional full `ngc --noEmit` run was
interrupted because it exceeded the intended lightweight local gate; it produced no diagnostic
before interruption and is not claimed as passed. The required `npm run typecheck` was rerun
after the last change.
