import {
  ConfigurableCrudField,
  ConfigurableCrudOption,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

/**
 * Tenant payment gateways (Financial): the tenant's own accounts used to charge its customers.
 * Independent from MNSCloud Pay bank partners (System > Pay). The gateway list comes from the
 * tenant catalog API; each gateway shows only the fields its integration needs.
 */
export const MNSCLOUD_PAY = 'mnscloud_pay';
export const INTER_OWN_ACCOUNT = 'inter_business';
export const ASAAS_OWN_ACCOUNT = 'asaas';

const statusOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];
const yesNoOptions: readonly ConfigurableCrudOption[] = [
  { value: 1, label: 'Yes' },
  { value: 0, label: 'No' },
];
const environmentOptions: readonly ConfigurableCrudOption[] = [
  { value: 'production', label: 'Production' },
  { value: 'sandbox', label: 'Sandbox' },
];
const receiveMethodOptions: readonly ConfigurableCrudOption[] = [
  { value: 'BOLETO,PIX', label: 'Boleto and Pix' },
  { value: 'BOLETO', label: 'Boleto only' },
  { value: 'PIX', label: 'Pix only' },
];
const companyTypeOptions: readonly ConfigurableCrudOption[] = [
  { value: 'LIMITED', label: 'Limited Company (LTDA)' },
  { value: 'MEI', label: 'Individual Microentrepreneur (MEI)' },
  { value: 'ASSOCIATION', label: 'Association / Non-profit' },
];
const payoutModeOptions: readonly ConfigurableCrudOption[] = [
  { value: 'DAILY_BATCH', label: 'Daily batch (recommended)' },
  { value: 'IMMEDIATE', label: 'Immediate on settlement' },
  { value: 'MANUAL', label: 'Manual withdrawal' },
];
const pixKeyTypeOptions: readonly ConfigurableCrudOption[] = [
  { value: 'CNPJ', label: 'CNPJ' },
  { value: 'CPF', label: 'CPF' },
];
/** Fallback until the catalog loads; the API remains the source of truth. Only MNSCloud Pay is offered. */
export const defaultGatewayOptions: readonly ConfigurableCrudOption[] = [
  { value: MNSCLOUD_PAY, label: 'MNSCloud Pay' },
];

export const GATEWAY_PEM_FIELDS = ['certPem', 'keyPem'] as const;
const CREDENTIAL_FIELDS = ['clientId', 'clientSecret', ...GATEWAY_PEM_FIELDS] as const;

const isInter = ({ values }: { values: ConfigurableCrudRecord }) =>
  String(values['provider'] ?? '') === INTER_OWN_ACCOUNT;
const isAsaas = ({ values }: { values: ConfigurableCrudRecord }) =>
  String(values['provider'] ?? '') === ASAAS_OWN_ACCOUNT;
const isMnscloudPay = ({ values }: { values: ConfigurableCrudRecord }) =>
  String(values['provider'] ?? '') === MNSCLOUD_PAY;

/** Own-bank gateways (Inter, Asaas) receive payment webhooks; MNSCloud Pay manages its own. */
export const hasWebhook = (row: ConfigurableCrudRecord): boolean => {
  const provider = String(row['FgaProvider'] ?? '');
  return provider === INTER_OWN_ACCOUNT || provider === ASAAS_OWN_ACCOUNT;
};

export const isMnscloudPayRow = (row: ConfigurableCrudRecord): boolean =>
  String(row['FgaProvider'] ?? '') === MNSCLOUD_PAY;

export type TaxIdentityKind = 'loading' | 'cnpj' | 'cpf' | 'missing';

/** Classifies a Brazilian tax document (CPF = 11 digits, CNPJ = 14 digits) for PF/PJ fields. */
export function resolveTaxIdentityKind(taxId: unknown): TaxIdentityKind {
  const digits = String(taxId ?? '').replace(/\D/g, '');
  if (digits.length === 14) return 'cnpj';
  if (digits.length === 11) return 'cpf';
  return 'missing';
}

const WEBHOOK_LABELS: Record<string, string> = {
  registered: 'Webhook active',
  failed: 'Webhook failed',
  none: 'No webhook',
};

const hideUnlessInter = (context: { values: ConfigurableCrudRecord }) => !isInter(context);
const hideUnlessAsaas = (context: { values: ConfigurableCrudRecord }) => !isAsaas(context);
const hideUnlessSupportedGateway = (context: { values: ConfigurableCrudRecord }) =>
  !isMnscloudPay(context) && !isInter(context) && !isAsaas(context);

const requiredOnCreate = ({
  editing,
  values,
}: {
  editing: boolean;
  values: ConfigurableCrudRecord;
}) => !editing && isInter({ values });

const requiredAsaasOnCreate = ({
  editing,
  values,
}: {
  editing: boolean;
  values: ConfigurableCrudRecord;
}) => !editing && isAsaas({ values });

const asaasApiKeyHelp = ({ editing }: { editing: boolean }) =>
  editing
    ? 'Generated in Asaas > Integrations > API Keys; leave "allow transfers via API" unchecked; never share it. Leave empty to keep the stored API Key.'
    : 'Generated in Asaas > Integrations > API Keys; leave "allow transfers via API" unchecked; never share it.';

const interClientIdHelp = ({ editing }: { editing: boolean }) =>
  `Generated in Inter internet banking > Integrations/API; stored sealed and never shown again.${editing ? ' Leave empty on edit to keep the current Client ID.' : ''}`;
const interClientSecretHelp = ({ editing }: { editing: boolean }) =>
  `Generated in Inter internet banking > Integrations/API; stored sealed and never shown again.${editing ? ' Leave empty on edit to keep the current Client Secret.' : ''}`;
const interCertificateHelp = ({ editing }: { editing: boolean }) =>
  `Generated in Inter internet banking > Integrations/API; upload the .crt file as downloaded; stored sealed and never shown again.${editing ? ' Leave empty on edit to keep the current certificate.' : ''}`;
const interPrivateKeyHelp = ({ editing }: { editing: boolean }) =>
  `Generated in Inter internet banking > Integrations/API; upload the .key file as downloaded; stored sealed and never shown again.${editing ? ' Leave empty on edit to keep the current private key.' : ''}`;

function buildGatewayFields(
  getTaxIdentityKind: () => TaxIdentityKind,
): ConfigurableCrudField[] {
  return [
  {
    key: 'status',
    source: 'FgaIsActive',
    label: 'Status',
    type: 'status',
    span: 1,
    options: statusOptions,
    help: 'Inactive accounts issue nothing, but existing charges keep settling.',
  },
  {
    key: 'provider',
    source: 'FgaProvider',
    label: 'Gateway',
    type: 'select',
    span: 1,
    required: true,
    disabledWhen: ({ editing }) => editing,
    translateOptions: false,
    help: 'Which bank integration to use: MNSCloud Pay is an account opened by MNSCloud with our banking partner; Asaas own account uses your existing Asaas account via API key; Inter uses your Inter account via certificate.',
  },
  {
    key: 'name',
    source: 'FgaName',
    label: 'Name',
    required: true,
    span: 1,
    help: 'How this gateway appears in lists and in charge selection.',
  },
  {
    key: 'environment',
    source: 'FgaEnvironment',
    label: 'Environment',
    type: 'select',
    span: 1,
    required: true,
    options: environmentOptions,
    hiddenWhen: hideUnlessSupportedGateway,
    help: 'Production issues real charges; Sandbox is only for tests with sandbox credentials.',
  },
  {
    key: 'isDefault',
    source: 'FgaIsDefault',
    label: 'Default for boletos',
    type: 'select',
    span: 1,
    options: yesNoOptions,
    help: 'Used for every charge whose method has no specific route in Gateway per payment method; only one default.',
  },
  {
    key: 'accountNumber',
    source: 'FgaAccountNumber',
    label: 'Checking account',
    tab: 'financial',
    span: 1,
    required: true,
    autocomplete: 'off',
    help: 'Inter checking account number (x-conta-corrente).',
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'receiveMethods',
    source: 'FgaReceiveMethods',
    label: 'Methods accepted by this account',
    type: 'select',
    tab: 'financial',
    span: 1,
    required: true,
    options: receiveMethodOptions,
    help: 'Payment methods issued by this account; credit card is configured in Gateway per payment method.',
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    key: 'autoCancelDays',
    source: 'FgaAutoCancelDays',
    label: 'Days to cancel after due date',
    type: 'number',
    tab: 'financial',
    span: 1,
    required: true,
    help: 'From 0 to 60 days; after this many days unpaid, the bank cancels the boleto or Pix (30 is common).',
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    key: 'finePercent',
    label: 'Fine percentage (%)',
    source: 'FgaFinePercent',
    type: 'number',
    span: 1,
    tab: 'financial',
    hiddenWhen: hideUnlessSupportedGateway,
    help: 'Charged once after the due date; legal maximum is 2% (e.g. 2).',
  },
  {
    tab: 'financial',
    key: 'interestPercentMonthly',
    source: 'FgaInterestPercentMonthly',
    label: 'Monthly interest (%)',
    help: 'Charged pro rata per day after the due date; legal maximum is 1% per month (e.g. 1).',
    type: 'number',
    span: 1,
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    help: 'Discount percentage for paying up to the limit days before the due date; leave empty for none.',
    source: 'FgaDiscountPercent',
    key: 'discountPercent',
    span: 1,
    tab: 'financial',
    type: 'number',
    label: 'Discount percentage (%)',
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    label: 'Discount days limit',
    source: 'FgaDiscountDays',
    type: 'number',
    tab: 'financial',
    key: 'discountDays',
    span: 1,
    hiddenWhen: hideUnlessSupportedGateway,
    help: 'Number of days before the due date to qualify for the discount; leave empty for none.',
  },
  {
    key: 'apiKey',
    label: 'API Key',
    type: 'password',
    tab: 'authentication',
    autocomplete: 'new-password',
    translateLabel: false,
    fromRecord: () => '',
    requiredWhen: requiredAsaasOnCreate,
    helpWhen: asaasApiKeyHelp,
    hiddenWhen: hideUnlessAsaas,
  },
  {
    key: 'clientId',
    label: 'Client ID',
    tab: 'authentication',
    autocomplete: 'off',
    translateLabel: false,
    fromRecord: () => '',
    requiredWhen: requiredOnCreate,
    helpWhen: interClientIdHelp,
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'clientSecret',
    label: 'Client Secret',
    type: 'password',
    tab: 'authentication',
    autocomplete: 'new-password',
    translateLabel: false,
    fromRecord: () => '',
    requiredWhen: requiredOnCreate,
    helpWhen: interClientSecretHelp,
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'certPem',
    label: 'Certificate (.crt)',
    type: 'file',
    accept: '.crt,.pem',
    tab: 'authentication',
    span: 2,
    fromRecord: () => '',
    requiredWhen: requiredOnCreate,
    helpWhen: interCertificateHelp,
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'keyPem',
    label: 'Private key (.key)',
    type: 'file',
    accept: '.key,.pem',
    tab: 'authentication',
    span: 2,
    fromRecord: () => '',
    requiredWhen: requiredOnCreate,
    helpWhen: interPrivateKeyHelp,
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'companyType',
    label: 'Company type',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: companyTypeOptions,
    help: 'As shown in the CNPJ registration (LTDA for Limited Company, MEI, Association).',
    requiredWhen: (context) => isMnscloudPay(context) && getTaxIdentityKind() === 'cnpj',
    hiddenWhen: (context) => !isMnscloudPay(context) || getTaxIdentityKind() !== 'cnpj',
  },
  {
    key: 'incomeValue',
    label: 'Estimated monthly revenue',
    type: 'number',
    tab: 'financial',
    span: 1,
    help: 'Used by the bank in the account analysis (KYC); provide a realistic value in BRL.',
    requiredWhen: (context) => isMnscloudPay(context),
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'birthDate',
    label: 'Birth date',
    type: 'date',
    tab: 'financial',
    span: 1,
    help: 'Birth date of the CPF holder.',
    requiredWhen: (context) => isMnscloudPay(context) && getTaxIdentityKind() === 'cpf',
    hiddenWhen: (context) => !isMnscloudPay(context) || getTaxIdentityKind() !== 'cpf',
  },
  {
    key: 'mobilePhone',
    label: 'Commercial mobile phone',
    tab: 'financial',
    span: 1,
    help: 'Receives the bank activation and security SMS.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutMode',
    label: 'Payout mode',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: payoutModeOptions,
    help: 'Daily batch (recommended, one transfer per day), Immediate (per payment, more transfer fees), or Manual.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutMinAmount',
    label: 'Minimum payout amount',
    type: 'number',
    tab: 'financial',
    span: 1,
    help: 'Minimum R$ 50.00; balances below this amount wait for the next payout.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutPixKeyType',
    label: 'Payout Pix key type',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: pixKeyTypeOptions,
    help: 'Type of the payout Pix key; must match the CPF or CNPJ of the tax identity.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutPixKey',
    label: 'Payout Pix key',
    tab: 'financial',
    span: 1,
    help: 'Must belong to the same CPF or CNPJ as the tax identity, otherwise the bank refuses the payout.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
];
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function optionalNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function billingFields(values: ConfigurableCrudRecord) {
  return {
    finePercent: optionalNumber(values['finePercent']),
    interestPercentMonthly: optionalNumber(values['interestPercentMonthly']),
    discountPercent: optionalNumber(values['discountPercent']),
    discountDays: optionalNumber(values['discountDays']),
  };
}

export function createPaymentGatewayConfig(
  options: { getTaxIdentityKind?: () => TaxIdentityKind } = {},
) {
  const getTaxIdentityKind = options.getTaxIdentityKind ?? (() => 'missing' as TaxIdentityKind);
  return defineCrud({
    serverSidePagination: true,
    endpoint: 'financial/gateway-accounts',
    uuidField: 'FgaUUID',
    pageTitle: 'Payment Gateways',
    pageDescription: 'Your own gateway accounts used to issue boletos and Pix to your customers.',
    createTitle: 'New payment gateway',
    editTitle: 'Edit payment gateway',
    dialogDescription: 'Select the gateway; only the fields its integration requires are shown.',
    searchPlaceholder: 'ID, name, gateway or account',
    emptyLabel: 'No payment gateways found.',
    savedMessage: 'Payment gateway saved.',
    canDelete: true,
    bulkDelete: true,
    statusOptions,
    formNotice: (context) =>
      context && isMnscloudPay(context) && getTaxIdentityKind() === 'missing'
        ? {
            tone: 'warning',
            icon: 'warning',
            message:
              'Billing > Tax identity is not configured. Complete it before setting up MNSCloud Pay.',
          }
        : null,
    tabLabels: {
      record: 'Identification',
      financial: 'Account and charges',
      authentication: 'Credentials',
    },
    initialValues: {
      status: 1,
      provider: MNSCLOUD_PAY,
      name: 'MNSCloud Pay',
      environment: 'production',
      isDefault: 1,
      accountNumber: '',
      receiveMethods: 'BOLETO,PIX',
      autoCancelDays: 30,
      clientId: '',
      clientSecret: '',
      certPem: '',
      keyPem: '',
      companyType: null,
      incomeValue: null,
      birthDate: null,
      mobilePhone: '',
      payoutMode: 'DAILY_BATCH',
      payoutMinAmount: 50,
      payoutPixKeyType: 'CNPJ',
      payoutPixKey: '',
    },
    fields: buildGatewayFields(getTaxIdentityKind),
  columns: [
    { id: 'id', label: 'ID', field: 'FgaID', kind: 'text' },
    { id: 'name', label: 'Name', field: 'FgaName', kind: 'identity' },
    {
      id: 'provider',
      label: 'Gateway',
      field: 'FgaProvider',
      options: defaultGatewayOptions,
      translateValue: false,
    },
    {
      id: 'environment',
      label: 'Environment',
      field: 'FgaEnvironment',
      options: environmentOptions,
    },
    { id: 'account', label: 'Checking account', field: 'FgaAccountNumber', kind: 'text' },
    {
      id: 'certificate',
      label: 'Certificate expires',
      field: 'FgaCertificateExpiresAt',
      kind: 'date',
    },
    {
      id: 'webhook',
      label: 'Webhook',
      field: 'webhookStatus',
      kind: 'status',
      sortable: false,
      value: (row, translate) =>
        hasWebhook(row)
          ? translate(
              WEBHOOK_LABELS[String(row['webhookStatus'] ?? 'none')] ?? WEBHOOK_LABELS['none'],
            )
          : '-',
      chipClass: (_value, row) => {
        if (!hasWebhook(row)) return 'chip-skipped';
        const status = String(row['webhookStatus'] ?? 'none');
        return status === 'registered'
          ? 'chip-success'
          : status === 'failed'
            ? 'chip-failed'
            : 'chip-skipped';
      },
    },
    { id: 'default', label: 'Default for boletos', field: 'FgaIsDefault', kind: 'boolean' },
    { id: 'status', label: 'Status', field: 'FgaIsActive', kind: 'status' },
  ],
  filterActions: [
    {
      key: 'method-routes',
      label: 'Gateway per payment method',
      icon: 'alt_route',
      tooltip: 'Choose which gateway account issues charges for each payment method.',
    },
  ],
    rowActions: [
      { key: 'validate', label: 'Validate connection', icon: 'verified' },
      { key: 'webhook', label: 'Register webhook', icon: 'webhook', visible: hasWebhook },
      { key: 'next-steps', label: 'Next steps', icon: 'checklist', visible: isMnscloudPayRow },
    ],
  payload: (values, editing) => {
    const provider = text(values['provider']);
    if (provider === MNSCLOUD_PAY) {
      return {
        name: text(values['name']),
        ...(editing ? {} : { provider: MNSCLOUD_PAY }),
        environment: text(values['environment']) || 'production',
        receiveMethods: text(values['receiveMethods']) || 'BOLETO,PIX',
        autoCancelDays: Number(values['autoCancelDays']) || 30,
        isDefault: Number(values['isDefault']) === 1 ? 1 : 0,
        isActive: Number(values['status']) === 1 ? 1 : 0,
        ...billingFields(values),
      };
    }
    if (provider === ASAAS_OWN_ACCOUNT) {
      const apiKey = text(values['apiKey']);
      const credentials: Record<string, string> = {};
      if (apiKey) credentials['apiKey'] = apiKey;
      if (!editing && !apiKey) {
        throw new Error('Provide the Asaas API Key.');
      }
      return {
        name: text(values['name']),
        ...(editing ? {} : { provider: ASAAS_OWN_ACCOUNT }),
        environment: text(values['environment']),
        receiveMethods: text(values['receiveMethods']) || 'BOLETO,PIX',
        autoCancelDays: Number(values['autoCancelDays']) || 30,
        isDefault: Number(values['isDefault']) === 1 ? 1 : 0,
        isActive: Number(values['status']) === 1 ? 1 : 0,
        ...billingFields(values),
        ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
      };
    }

    const credentials: Record<string, string> = {};
    for (const key of CREDENTIAL_FIELDS) {
      const value = text(values[key]);
      if (value) credentials[key] = value;
    }
    const replacing = Object.keys(credentials).length > 0;
    if (replacing && CREDENTIAL_FIELDS.some((key) => !credentials[key])) {
      throw new Error('Provide Client ID, Client Secret, certificate and private key together.');
    }
    return {
      name: text(values['name']),
      ...(editing ? {} : { provider: text(values['provider']) }),
      environment: text(values['environment']),
      accountNumber: text(values['accountNumber']).replace(/\D/g, ''),
      receiveMethods: text(values['receiveMethods']),
      autoCancelDays: Number(values['autoCancelDays']),
      isDefault: Number(values['isDefault']) === 1 ? 1 : 0,
      isActive: Number(values['status']) === 1 ? 1 : 0,
      ...billingFields(values),
      ...(replacing ? { credentials } : {}),
    };
  },
  });
}

export const paymentGatewayConfig = createPaymentGatewayConfig();
