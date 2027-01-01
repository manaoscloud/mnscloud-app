import { Component, signal } from '@angular/core';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudColumn,
  ConfigurableCrudFilterAction,
  ConfigurableCrudOption,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
  ConfigurableCrudRowAction,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  createPaymentGatewayConfig,
  defaultGatewayOptions,
  GATEWAY_PEM_FIELDS,
  hasWebhook,
  MNSCLOUD_PAY,
  resolveTaxIdentityKind,
  TaxIdentityKind,
} from './gateway-accounts-crud';
import { extractGatewayApiError, openGatewayMethodRoutesDialog } from './method-routes-dialog';
import { openPayNextStepsDialog } from './pay-next-steps-dialog';
import { readPemFileInput } from '../../../shared/crud/configurable-crud/pem-file-input';

@Component({
  selector: 'app-payment-gateway',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class FinancialPaymentGatewayPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  private readonly gatewayOptions =
    signal<readonly ConfigurableCrudOption[]>(defaultGatewayOptions);
  private readonly taxIdentityKind = signal<TaxIdentityKind>('loading');
  private readonly pemFileNames = new Map<string, string>();

  constructor() {
    super(
      createPaymentGatewayConfig({
        getTaxIdentityKind: () => this.taxIdentityKind?.() ?? 'loading',
      }),
    );
    void this.loadCatalog();
  }

  private async loadTaxIdentity(): Promise<void> {
    this.taxIdentityKind.set('loading');
    try {
      const response = await this.api.get<{ data?: { item?: { TidTaxId?: string | null } } }>(
        'billing/identity',
      );
      this.taxIdentityKind.set(resolveTaxIdentityKind(response?.data?.item?.TidTaxId));
    } catch {
      this.taxIdentityKind.set('missing');
    }
  }

  private async loadCatalog(): Promise<void> {
    try {
      const response = await this.api.get<{ data?: { items?: { code: string; name: string }[] } }>(
        'financial/gateway-providers',
      );
      const items = response?.data?.items ?? [];
      if (items.length) {
        this.gatewayOptions.set(items.map((item) => ({ value: item.code, label: item.name })));
      }
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
  }

  protected override lookupOptions(key: string): readonly ConfigurableCrudOption[] {
    return key === 'provider' ? this.gatewayOptions() : [];
  }

  override startCreate(): void {
    this.pemFileNames.clear();
    void this.loadTaxIdentity();
    super.startCreate();
  }

  override startEdit(row: ConfigurableCrudRecord): void {
    this.pemFileNames.clear();
    void this.loadTaxIdentity();
    super.startEdit(row);
    if (String(row['FgaProvider'] ?? '') === MNSCLOUD_PAY) {
      void this.api
        .get<{ data?: { item?: Record<string, unknown>; configured?: boolean } }>(
          'financial/gateway-accounts/mnscloud-pay/subaccount',
        )
        .then((res) => {
          const sub = res?.data?.item;
          if (sub) {
            if (sub['PtsCompanyType']) this.setFieldValue('companyType', sub['PtsCompanyType']);
            if (sub['PtsBirthDate']) this.setFieldValue('birthDate', sub['PtsBirthDate']);
            if (sub['PtsIncomeValue'] !== undefined) {
              this.setFieldValue('incomeValue', sub['PtsIncomeValue']);
            }
            if (sub['PtsMobilePhone']) this.setFieldValue('mobilePhone', sub['PtsMobilePhone']);
            if (sub['PtsPayoutMode']) this.setFieldValue('payoutMode', sub['PtsPayoutMode']);
            if (sub['PtsPayoutMinAmount'] !== undefined) {
              this.setFieldValue('payoutMinAmount', sub['PtsPayoutMinAmount']);
            }
            if (sub['PtsPayoutPixKeyType']) {
              this.setFieldValue('payoutPixKeyType', sub['PtsPayoutPixKeyType']);
            }
            if (sub['PtsPayoutPixKey']) this.setFieldValue('payoutPixKey', sub['PtsPayoutPixKey']);
          }
        })
        .catch(() => {});
    }
  }

  override async saveItem(saveAndNew = false): Promise<void> {
    const isMnsPay = String(this.formValues()['provider'] ?? '') === MNSCLOUD_PAY;
    if (isMnsPay) {
      const values = this.formValues();
      const identityKind =
        typeof this.taxIdentityKind === 'function' ? this.taxIdentityKind() : 'missing';
      const subData: Record<string, unknown> = {
        ...(identityKind === 'cnpj' ? { companyType: values['companyType'] || null } : {}),
        incomeValue: values['incomeValue'] === '' ? null : values['incomeValue'],
        ...(identityKind === 'cpf' ? { birthDate: values['birthDate'] || null } : {}),
        mobilePhone: values['mobilePhone'],
        payoutMode: values['payoutMode'],
        payoutMinAmount: values['payoutMinAmount'],
        payoutPixKeyType: values['payoutPixKeyType'],
        payoutPixKey: values['payoutPixKey'],
        // Used when setup creates the gateway account (after the bank opened the subaccount).
        gatewayAccount: {
          name: values['name'] || null,
          isDefault: values['isDefault'] ?? null,
          receiveMethods: values['receiveMethods'] || null,
          autoCancelDays: numberOrNull(values['autoCancelDays']),
          finePercent: numberOrNull(values['finePercent']),
          interestPercentMonthly: numberOrNull(values['interestPercentMonthly']),
          discountPercent: numberOrNull(values['discountPercent']),
          discountDays: numberOrNull(values['discountDays']),
        },
      };
      try {
        const sub = await this.api.get<{ data?: { configured?: boolean } }>(
          'financial/gateway-accounts/mnscloud-pay/subaccount',
        );
        if (sub?.data?.configured) {
          await this.api.put(
            'financial/gateway-accounts/mnscloud-pay/subaccount/payout-config',
            subData,
            { handledErrors: true },
          );
        } else {
          // Setup creates the MNSCloud Pay gateway account itself, with the subaccount.
          const setupResponse = await this.api.post<{
            data?: {
              item?: {
                PtsKycGeneralStatus?: string | null;
                PtsKycDocumentationStatus?: string | null;
              };
            };
          }>('financial/gateway-accounts/mnscloud-pay/subaccount/setup', subData, {
            handledErrors: true,
          });
          if (!this.editingRecord()) {
            this.snack.success(this.t('MNSCloud Pay configured.'));
            this.closeDialog();
            this.itemsResource.reload();
            if (this.dialog) {
              const item = setupResponse?.data?.item;
              await openPayNextStepsDialog(this.dialog, {
                generalStatus: item?.PtsKycGeneralStatus ?? null,
                documentationStatus: item?.PtsKycDocumentationStatus ?? null,
                requestApi: this.api,
              });
            }
            return;
          }
        }
      } catch (error) {
        this.snack.error(this.t(this.errorMessage(error)));
        // The failure may come after the gateway account was saved: keep the list current.
        this.itemsResource.reload();
        return;
      }
    }
    await super.saveItem(saveAndNew);
  }

  override onFileInput(key: string, event: Event): void {
    if (!(GATEWAY_PEM_FIELDS as readonly string[]).includes(key)) {
      super.onFileInput(key, event);
      return;
    }
    readPemFileInput(event, key, this.pemFileNames, (field, value) =>
      this.setFieldValue(field, value),
    );
  }

  override fieldFileName(key: string): string {
    return this.pemFileNames.get(key) ?? super.fieldFileName(key);
  }

  override statusChipTooltip(row: ConfigurableCrudRecord, column: ConfigurableCrudColumn): string {
    if (column.id !== 'webhook' || !hasWebhook(row) || row['webhookStatus'] !== 'failed') return '';
    return String(row['webhookError'] ?? '').trim();
  }

  private async registerWebhook(row: ConfigurableCrudRecord): Promise<void> {
    try {
      await this.api.post(`${this.config.endpoint}/${this.recordUUID(row)}/webhook`, {});
      this.snack.success(this.t('Webhook registered.'));
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
    this.itemsResource.reload();
  }

  protected override saveRequestOptions(): { idempotencyKey?: string; silent?: boolean } {
    return { silent: true };
  }

  protected override errorMessage(error: unknown): string {
    const gatewayError = extractGatewayApiError(error);
    if (!gatewayError) return super.errorMessage(error);
    return gatewayError.params ? this.t(gatewayError.key, gatewayError.params) : gatewayError.key;
  }

  override async handleFilterAction(action: ConfigurableCrudFilterAction): Promise<void> {
    if (action.key !== 'method-routes') return;
    const providerLabels: Record<string, string> = {};
    for (const option of this.gatewayOptions()) {
      providerLabels[String(option.value)] = option.label;
    }
    await openGatewayMethodRoutesDialog(this.dialog, { providerLabels, requestApi: this.api });
  }

  override async handleRowAction(
    action: ConfigurableCrudRowAction,
    row: ConfigurableCrudRecord,
  ): Promise<void> {
    if (action.key === 'next-steps') {
      await openPayNextStepsDialog(this.dialog, { requestApi: this.api });
      return;
    }
    if (action.key === 'webhook') {
      await this.registerWebhook(row);
      return;
    }
    if (action.key !== 'validate') return;
    try {
      if (String(row['FgaProvider'] ?? '') === MNSCLOUD_PAY) {
        // Setup is idempotent: for an existing subaccount it re-registers the webhook (new token).
        await this.api.post('financial/gateway-accounts/mnscloud-pay/subaccount/setup', {});
      }
      await this.api.post(`${this.config.endpoint}/${this.recordUUID(row)}/validate`, {});
      this.snack.success(this.t('Connection validated.'));
    } catch (error) {
      this.snack.error(this.t(this.errorMessage(error)));
    }
  }
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
