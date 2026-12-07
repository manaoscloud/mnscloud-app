import { IspAccountSelectorComponent } from '../../../shared/isp/isp-account-selector';
import { injectIspAccountApi } from '../../../shared/isp/isp-account-context';
import { Component, ViewEncapsulation, computed, effect, resource, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';

import { apiErrorFields } from '../../../services/api-error-fields';
import { FieldHelpComponent } from '../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../shared/forms/field-invalid.directive';
import { FieldRules } from '../../../shared/forms/field-validation';
import { MnsSearchSelectFieldComponent } from '../../../shared/forms/mns-search-select-field/mns-search-select-field';
import { injectRevealInvalidFields } from '../../../shared/forms/reveal-invalid-fields';
import { settingsErrorMessage } from '../../../shared/pages/settings-form';
import { SettingsPageComponent } from '../../../shared/pages/settings-page';

type IspSettingsForm = {
  revision: number | null;
  reduceAfterDays: string;
  trustUnlockDays: string;
  trustUnlockMax30: string;
  blockProfileUUID: string;
  billingNoticeDays: string;
  customerSuspendMaxDays: string;
  portalSuspendEnabled: '0' | '1';
  signalPollMinutes: string;
  rxWarnDbm: string;
  rxCriticalDbm: string;
};
type FieldKey =
  | 'reduceAfterDays'
  | 'trustUnlockDays'
  | 'trustUnlockMax30'
  | 'billingNoticeDays'
  | 'customerSuspendMaxDays'
  | 'signalPollMinutes'
  | 'rxWarnDbm'
  | 'rxCriticalDbm';

const ENDPOINT = 'isp/settings';
const POLICY_ENDPOINT = 'isp/settings/policy';
const ASSURANCE_ENDPOINT = 'isp/settings/assurance';

const INITIAL_FORM: IspSettingsForm = {
  revision: null,
  reduceAfterDays: '',
  trustUnlockDays: '3',
  trustUnlockMax30: '1',
  blockProfileUUID: '',
  billingNoticeDays: '15',
  customerSuspendMaxDays: '120',
  portalSuspendEnabled: '0',
  signalPollMinutes: '0',
  rxWarnDbm: '-27',
  rxCriticalDbm: '-30',
};

const inRange = (value: string, min: number, max: number) => {
  const number = Number(value);
  return value.trim() !== '' && Number.isInteger(number) && number >= min && number <= max;
};

/** Empty (no reduction stage) or a whole number of days from 1 to 365. */
export function validReduceAfterDays(value: string): boolean {
  return !value.trim() || inRange(value, 1, 365);
}

/** Whole number of days from 15 to 60 (legal minimum is 15 days from notice delivery). */
export function validBillingNoticeDays(value: string): boolean {
  return inRange(value, 15, 60);
}

/** 0 (polling off) or a whole number of minutes from 15 to 1440. */
export function validSignalPollMinutes(value: string): boolean {
  const number = Number(value);
  return (
    value.trim() !== '' &&
    Number.isInteger(number) &&
    (number === 0 || (number >= 15 && number <= 1440))
  );
}

/** Optical Rx threshold in dBm between -40 and -8 inclusive. */
export function validRxThresholdDbm(value: string): boolean {
  const number = Number(value);
  return value.trim() !== '' && Number.isFinite(number) && number >= -40 && number <= -8;
}

/** Critical optical threshold must be within [-40, -8] and strictly below the warning threshold. */
export function validRxCriticalDbm(critical: string, warn: string): boolean {
  if (!validRxThresholdDbm(critical)) return false;
  if (!validRxThresholdDbm(warn)) return true;
  return Number(critical) < Number(warn);
}

function readSettings(item: Record<string, unknown>): IspSettingsForm {
  return {
    revision: item['IstRevision'] === undefined ? null : Number(item['IstRevision']),
    reduceAfterDays: String(item['IstReduceAfterDays'] ?? ''),
    trustUnlockDays: String(item['IstTrustUnlockDays'] ?? '3'),
    trustUnlockMax30: String(item['IstTrustUnlockMax30'] ?? '1'),
    blockProfileUUID: String(item['IstBlockAuthenticationProfileAapUUID'] ?? ''),
    billingNoticeDays: String(item['IstBillingNoticeDays'] ?? '15'),
    customerSuspendMaxDays: String(item['IstCustomerSuspendMaxDays'] ?? '120'),
    portalSuspendEnabled: Number(item['IstPortalSuspendEnabled'] ?? 0) === 1 ? '1' : '0',
    signalPollMinutes: String(item['IstSignalPollMinutes'] ?? '0'),
    rxWarnDbm: String(item['IstRxWarnDbm'] ?? '-27'),
    rxCriticalDbm: String(item['IstRxCriticalDbm'] ?? '-30'),
  };
}

function dunningChanged(current: IspSettingsForm, base: IspSettingsForm): boolean {
  return (
    current.reduceAfterDays !== base.reduceAfterDays ||
    current.trustUnlockDays !== base.trustUnlockDays ||
    current.trustUnlockMax30 !== base.trustUnlockMax30 ||
    current.blockProfileUUID !== base.blockProfileUUID
  );
}

function policyChanged(current: IspSettingsForm, base: IspSettingsForm): boolean {
  return (
    current.billingNoticeDays !== base.billingNoticeDays ||
    current.customerSuspendMaxDays !== base.customerSuspendMaxDays ||
    current.portalSuspendEnabled !== base.portalSuspendEnabled
  );
}

function assuranceChanged(current: IspSettingsForm, base: IspSettingsForm): boolean {
  return (
    current.signalPollMinutes !== base.signalPollMinutes ||
    current.rxWarnDbm !== base.rxWarnDbm ||
    current.rxCriticalDbm !== base.rxCriticalDbm
  );
}

/**
 * ISP › Settings: dunning and hold policy of the subscriptions of the tenant (reduction stage,
 * block profile, trust unlock limits, billing notice waiting period and customer portal temporary
 * suspension). One record per tenant/account, created by the first read.
 */
@Component({
  selector: 'app-isp-settings',
  standalone: true,
  imports: [
    IspAccountSelectorComponent,
    SettingsPageComponent,
    MnsSearchSelectFieldComponent,
    FieldHelpComponent,
    FieldInvalidDirective,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslocoPipe,
  ],
  template: `
    <mns-isp-account-selector />
    <mns-settings-page
      [title]="'Parameters'"
      [description]="'Delinquency policy of your subscriptions: reduction stage, block profile and trust unlock.'"
      [loading]="loading()"
      [saving]="saving()"
      [dirty]="hasChanges()"
      [error]="feedback()"
      [success]="success()"
      (refresh)="refresh()"
      (cancel)="cancel()"
      (save)="save()"
    >
      <form class="form-grid">
        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'Reduce after (days overdue)' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="1"
            max="365"
            data-field-key="reduceAfterDays"
            [value]="form().reduceAfterDays"
            [mnsInvalid]="invalid('reduceAfterDays')"
            (input)="update({ reduceAfterDays: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'Reduce after (days overdue)' | transloco"
            [text]="'isp.reduceAfterHelp' | transloco"
          />
          <mat-error>{{
            'Enter a number between 1 and 365, or leave empty.' | transloco
          }}</mat-error>
        </mat-form-field>

        <mns-search-select-field
          fieldClass="span-1"
          data-field-key="blockProfileUUID"
          [label]="'isp.blockProfile' | transloco"
          [options]="profileOptions()"
          [clearable]="true"
          [value]="form().blockProfileUUID"
          [help]="'isp.blockProfileHelp' | transloco"
          (valueChange)="update({ blockProfileUUID: $any($event) ?? '' })"
        />

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'Trust unlock (days)' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="1"
            max="7"
            data-field-key="trustUnlockDays"
            [value]="form().trustUnlockDays"
            [mnsInvalid]="invalid('trustUnlockDays')"
            (input)="update({ trustUnlockDays: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'Trust unlock (days)' | transloco"
            [text]="'isp.trustUnlockDaysHelp' | transloco"
          />
          <mat-error>{{ 'Enter a number between 1 and 7.' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'Trust unlocks per 30 days' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="0"
            max="30"
            data-field-key="trustUnlockMax30"
            [value]="form().trustUnlockMax30"
            [mnsInvalid]="invalid('trustUnlockMax30')"
            (input)="update({ trustUnlockMax30: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'Trust unlocks per 30 days' | transloco"
            [text]="'isp.trustUnlockMaxHelp' | transloco"
          />
          <mat-error>{{ 'Enter a number between 0 and 30.' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.billingNoticeDays' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="15"
            max="60"
            data-field-key="billingNoticeDays"
            [value]="form().billingNoticeDays"
            [mnsInvalid]="invalid('billingNoticeDays')"
            (input)="update({ billingNoticeDays: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.billingNoticeDays' | transloco"
            [text]="'isp.settings.billingNoticeDaysHelp' | transloco"
          />
          <mat-error>{{ 'isp.settings.billingNoticeDaysError' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.customerSuspendMaxDays' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="1"
            max="120"
            data-field-key="customerSuspendMaxDays"
            [value]="form().customerSuspendMaxDays"
            [mnsInvalid]="invalid('customerSuspendMaxDays')"
            (input)="update({ customerSuspendMaxDays: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.customerSuspendMaxDays' | transloco"
            [text]="'isp.settings.customerSuspendMaxDaysHelp' | transloco"
          />
          <mat-error>{{ 'isp.settings.customerSuspendMaxDaysError' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.portalSuspendEnabled' | transloco }}</mat-label>
          <mat-select
            data-field-key="portalSuspendEnabled"
            [value]="form().portalSuspendEnabled"
            (selectionChange)="update({ portalSuspendEnabled: $event.value })"
          >
            <mat-option value="1">{{ 'Yes' | transloco }}</mat-option>
            <mat-option value="0">{{ 'No' | transloco }}</mat-option>
          </mat-select>
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.portalSuspendEnabled' | transloco"
            [text]="'isp.settings.portalSuspendEnabledHelp' | transloco"
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.signalPollMinutes' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="0"
            max="1440"
            step="1"
            data-field-key="signalPollMinutes"
            [value]="form().signalPollMinutes"
            [mnsInvalid]="invalid('signalPollMinutes')"
            (input)="update({ signalPollMinutes: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.signalPollMinutes' | transloco"
            [text]="'isp.settings.signalPollMinutesHelp' | transloco"
          />
          <mat-error>{{ 'isp.settings.signalPollMinutesError' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.rxWarnDbm' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="-40"
            max="-8"
            step="0.1"
            data-field-key="rxWarnDbm"
            [value]="form().rxWarnDbm"
            [mnsInvalid]="invalid('rxWarnDbm')"
            (input)="update({ rxWarnDbm: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.rxWarnDbm' | transloco"
            [text]="'isp.settings.rxWarnDbmHelp' | transloco"
          />
          <mat-error>{{ 'isp.settings.rxWarnDbmError' | transloco }}</mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="span-1">
          <mat-label>{{ 'isp.settings.rxCriticalDbm' | transloco }}</mat-label>
          <input
            matInput
            type="number"
            min="-40"
            max="-8"
            step="0.1"
            data-field-key="rxCriticalDbm"
            [value]="form().rxCriticalDbm"
            [mnsInvalid]="invalid('rxCriticalDbm')"
            (input)="update({ rxCriticalDbm: value($event) })"
          />
          <mns-field-help
            matIconSuffix
            [label]="'isp.settings.rxCriticalDbm' | transloco"
            [text]="'isp.settings.rxCriticalDbmHelp' | transloco"
          />
          <mat-error>{{ 'isp.settings.rxCriticalDbmError' | transloco }}</mat-error>
        </mat-form-field>
      </form>
    </mns-settings-page>
  `,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'app-fade-in-host' },
})
export class IspSettingsPage {
  private readonly api = injectIspAccountApi(ENDPOINT);
  private readonly revealInvalid = injectRevealInvalidFields();

  private readonly state = signal<IspSettingsForm>({ ...INITIAL_FORM });
  private readonly baseline = signal<IspSettingsForm>({ ...INITIAL_FORM });
  private readonly lastItem = signal<Record<string, unknown>>({});
  private readonly savingState = signal(false);
  private readonly feedbackState = signal<string | null>(null);
  private readonly successState = signal<string | null>(null);
  private readonly serverInvalid = signal<ReadonlySet<string>>(new Set());

  private readonly rules = new FieldRules<FieldKey>({
    reduceAfterDays: () => validReduceAfterDays(this.state().reduceAfterDays),
    trustUnlockDays: () => inRange(this.state().trustUnlockDays, 1, 7),
    trustUnlockMax30: () => inRange(this.state().trustUnlockMax30, 0, 30),
    billingNoticeDays: () => validBillingNoticeDays(this.state().billingNoticeDays),
    customerSuspendMaxDays: () => inRange(this.state().customerSuspendMaxDays, 1, 120),
    signalPollMinutes: () => validSignalPollMinutes(this.state().signalPollMinutes),
    rxWarnDbm: () => validRxThresholdDbm(this.state().rxWarnDbm),
    rxCriticalDbm: () => validRxCriticalDbm(this.state().rxCriticalDbm, this.state().rxWarnDbm),
  });

  private readonly parameters = resource({
    loader: async () =>
      (await this.api.get<{ data?: { item?: Record<string, unknown> } }>(ENDPOINT))?.data?.item ??
      {},
  });

  private readonly profiles = resource({
    loader: async () =>
      (
        await this.api.get<{ data?: { items?: Record<string, unknown>[] } }>(
          'authentication/profiles?limit=200',
        )
      )?.data?.items ?? [],
  });

  readonly form = this.state.asReadonly();
  readonly loading = computed(() => this.parameters.isLoading());
  readonly saving = this.savingState.asReadonly();
  readonly feedback = this.feedbackState.asReadonly();
  readonly success = this.successState.asReadonly();
  readonly hasChanges = computed(() => {
    const current = this.state();
    const base = this.baseline();
    return (
      dunningChanged(current, base) ||
      policyChanged(current, base) ||
      assuranceChanged(current, base)
    );
  });

  constructor() {
    effect(() => {
      if (this.parameters.hasValue()) this.apply(this.parameters.value());
    });
    effect(() => {
      const error = this.parameters.error();
      if (error) this.feedbackState.set(settingsErrorMessage(error, 'Failed to load parameters.'));
    });
  }

  private apply(item: Record<string, unknown>): void {
    this.lastItem.set(item);
    const parsed = readSettings(item);
    this.state.set(parsed);
    this.baseline.set({ ...parsed });
    this.serverInvalid.set(new Set());
  }

  profileOptions() {
    return (this.profiles.value() ?? []).map((item) => ({
      value: String(item['AapUUID']),
      label: String(item['AapName'] ?? item['AapUUID']),
    }));
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  update(patch: Partial<IspSettingsForm>) {
    this.state.update((current) => ({ ...current, ...patch }));
    const keys = Object.keys(patch);
    if (keys.some((key) => this.serverInvalid().has(key))) {
      this.serverInvalid.update((set) => new Set([...set].filter((key) => !keys.includes(key))));
    }
  }

  invalid(key: FieldKey): boolean {
    return this.rules.invalid(key) || this.serverInvalid().has(key);
  }

  refresh() {
    if (this.savingState()) return;
    this.feedbackState.set(null);
    this.successState.set(null);
    this.parameters.reload();
  }

  cancel() {
    this.state.set({ ...this.baseline() });
    this.rules.reset();
    this.serverInvalid.set(new Set());
    this.feedbackState.set(null);
    this.successState.set(null);
  }

  async save() {
    if (this.savingState() || this.loading()) return;
    this.feedbackState.set(null);
    this.successState.set(null);
    if (!this.rules.check()) return this.revealInvalid();

    const current = this.state();
    const base = this.baseline();
    const saveDunning = dunningChanged(current, base);
    const savePolicy = policyChanged(current, base);
    const saveAssurance = assuranceChanged(current, base);
    if (!saveDunning && !savePolicy && !saveAssurance) return;

    this.savingState.set(true);
    let mergedItem: Record<string, unknown> = { ...this.lastItem() };
    let revision = current.revision;
    try {
      if (saveDunning) {
        const result = await this.api.put<{ data?: { item?: Record<string, unknown> } }>(ENDPOINT, {
          revision,
          reduceAfterDays: current.reduceAfterDays.trim() ? Number(current.reduceAfterDays) : null,
          trustUnlockDays: Number(current.trustUnlockDays),
          trustUnlockMax30: Number(current.trustUnlockMax30),
          blockAuthenticationProfileUUID: current.blockProfileUUID || null,
        });
        const item = result?.data?.item ?? {};
        mergedItem = { ...mergedItem, ...item };
        if (mergedItem['IstRevision'] !== undefined) {
          revision = Number(mergedItem['IstRevision']);
        }
        // Keep dunning fields and revision in sync even if a later call fails.
        const synced = readSettings(mergedItem);
        this.lastItem.set(mergedItem);
        this.baseline.update((prev) => ({
          ...prev,
          revision: synced.revision,
          reduceAfterDays: synced.reduceAfterDays,
          trustUnlockDays: synced.trustUnlockDays,
          trustUnlockMax30: synced.trustUnlockMax30,
          blockProfileUUID: synced.blockProfileUUID,
        }));
        this.state.update((prev) => ({ ...prev, revision: synced.revision }));
      }
      if (savePolicy) {
        const result = await this.api.put<{ data?: { item?: Record<string, unknown> } }>(
          POLICY_ENDPOINT,
          {
            revision,
            billingNoticeDays: Number(current.billingNoticeDays),
            customerSuspendMaxDays: Number(current.customerSuspendMaxDays),
            portalSuspendEnabled: current.portalSuspendEnabled === '1',
          },
        );
        const item = result?.data?.item ?? {};
        mergedItem = { ...mergedItem, ...item };
        if (mergedItem['IstRevision'] !== undefined) {
          revision = Number(mergedItem['IstRevision']);
        }
        // Keep policy fields and revision in sync even if the assurance call below fails.
        const synced = readSettings(mergedItem);
        this.lastItem.set(mergedItem);
        this.baseline.update((prev) => ({
          ...prev,
          revision: synced.revision,
          billingNoticeDays: synced.billingNoticeDays,
          customerSuspendMaxDays: synced.customerSuspendMaxDays,
          portalSuspendEnabled: synced.portalSuspendEnabled,
        }));
        this.state.update((prev) => ({ ...prev, revision: synced.revision }));
      }
      if (saveAssurance) {
        const result = await this.api.put<{ data?: { item?: Record<string, unknown> } }>(
          ASSURANCE_ENDPOINT,
          {
            revision,
            signalPollMinutes: Number(current.signalPollMinutes),
            rxWarnDbm: Number(current.rxWarnDbm),
            rxCriticalDbm: Number(current.rxCriticalDbm),
          },
        );
        const item = result?.data?.item ?? {};
        mergedItem = { ...mergedItem, ...item };
      }
      this.apply(mergedItem);
      this.rules.reset();
      this.successState.set('Parameters saved successfully.');
    } catch (error) {
      const fields = apiErrorFields(error);
      if (fields.length) {
        this.serverInvalid.set(new Set(fields));
        this.revealInvalid();
      }
      this.feedbackState.set(settingsErrorMessage(error, 'Failed to save parameters.'));
    } finally {
      this.savingState.set(false);
    }
  }
}
