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

const keepSecretHelp = ({ editing }: { editing: boolean }) =>
  editing ? 'Leave empty to keep the stored credentials. Replacing requires all fields.' : '';

const fields: ConfigurableCrudField[] = [
  {
    key: 'status',
    source: 'FgaIsActive',
    label: 'Status',
    type: 'status',
    span: 1,
    options: statusOptions,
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
  },
  { key: 'name', source: 'FgaName', label: 'Name', required: true, span: 1 },
  {
    key: 'environment',
    source: 'FgaEnvironment',
    label: 'Environment',
    type: 'select',
    span: 1,
    required: true,
    options: environmentOptions,
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    key: 'isDefault',
    source: 'FgaIsDefault',
    label: 'Default for boletos',
    type: 'select',
    span: 1,
    options: yesNoOptions,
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
    help: 'Boleto and Pix for this account. Credit card is configured in the Gateway per payment method button of the list (MNSCloud Pay and Asaas own account).',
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
    help: 'Between 0 and 60 days. After this period the bank cancels the unpaid charge.',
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
    help: 'Fine penalty applied after due date (e.g. 2.00%).',
  },
  {
    tab: 'financial',
    key: 'interestPercentMonthly',
    source: 'FgaInterestPercentMonthly',
    label: 'Monthly interest (%)',
    help: 'Monthly interest rate applied after due date (e.g. 1.00%).',
    type: 'number',
    span: 1,
    hiddenWhen: hideUnlessSupportedGateway,
  },
  {
    help: 'Discount percentage if paid in advance.',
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
    help: 'Number of days before due date to qualify for discount.',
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
    helpWhen: keepSecretHelp,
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
    helpWhen: keepSecretHelp,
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
    hiddenWhen: hideUnlessInter,
  },
  {
    key: 'companyType',
    label: 'Company type',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: companyTypeOptions,
    help: 'Required for a CNPJ tax identity.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'incomeValue',
    label: 'Estimated monthly revenue',
    type: 'number',
    tab: 'financial',
    span: 1,
    requiredWhen: (context) => isMnscloudPay(context),
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'birthDate',
    label: 'Birth date',
    type: 'date',
    tab: 'financial',
    span: 1,
    help: 'Required when the tax identity is a CPF.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'mobilePhone',
    label: 'Commercial mobile phone',
    tab: 'financial',
    span: 1,
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutMode',
    label: 'Payout mode',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: payoutModeOptions,
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutMinAmount',
    label: 'Minimum payout amount',
    type: 'number',
    tab: 'financial',
    span: 1,
    help: 'Minimum R$ 50.00 for automatic payouts.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutPixKeyType',
    label: 'Payout Pix key type',
    type: 'select',
    tab: 'financial',
    span: 1,
    options: pixKeyTypeOptions,
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
  {
    key: 'payoutPixKey',
    label: 'Payout Pix key',
    tab: 'financial',
    span: 1,
    help: 'Same ownership: the CPF or CNPJ of the tenant tax identity.',
    hiddenWhen: (context) => !isMnscloudPay(context),
  },
];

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

export const paymentGatewayConfig = defineCrud({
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
  fields,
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
