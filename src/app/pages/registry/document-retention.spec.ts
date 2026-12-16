import { documentTypeRetentionMonths } from './document-types/document-types';
import {
  documentDisposalChipClass,
  documentDisposalRequestedBy,
  documentDisposalText,
  documentCustomerHoldAtText,
  documentCustomerHoldText,
  documentOnCustomerHold,
  gedCustomerMode,
  documentLegalHoldText,
  documentRetentionRowActions,
  documentRetentionUntilText,
  normalizeUuid,
  isoToLocalDateTime,
} from './document-retention';
import { gedRetentionErrorMessage } from '../../shared/ged/ged-retention-error';

describe('document retention helpers', () => {
  const dict: Record<string, string> = {
    'documents.retention.keptUntilBase': 'Kept until base date',
    'documents.retention.legalHold': 'Legal hold',
    'documents.retention.disposalRequested': 'Disposal requested',
    'documents.retention.customerHold': 'Customer hold',
  };
  const t = (key: string) => dict[key] ?? key;

  it('formats the retention date and the pending sentinel', () => {
    expect(documentRetentionUntilText({ RdcRetentionUntil: '2031-03-09' }, t)).toBe('09/03/2031');
    expect(documentRetentionUntilText({ RdcRetentionUntil: '9999-12-31' }, t)).toBe(
      'Kept until base date',
    );
    expect(documentRetentionUntilText({ RdcRetentionUntil: null }, t)).toBe('-');
  });

  it('shows hold and disposal badges', () => {
    expect(documentLegalHoldText({ RdcLegalHold: 1 }, t)).toBe('Legal hold');
    expect(documentLegalHoldText({ RdcLegalHold: 0 }, t)).toBe('-');
    expect(documentDisposalText({ RdcDisposalState: 'requested' }, t)).toBe('Disposal requested');
    expect(documentDisposalChipClass({ RdcDisposalState: 'requested' })).toBe('chip-warning');
  });

  it('reads customer hold and customer-mode helpers', () => {
    const row = {
      RdcCustomerHold: 1,
      RdcCustomerHoldAt: '2026-12-15 10:20:00',
      GacOperationMode: 'customer',
    };
    expect(documentOnCustomerHold(row)).toBeTrue();
    expect(documentCustomerHoldText(row, t)).toBe('Customer hold');
    expect(documentCustomerHoldAtText(row)).toMatch(/^2026-12-15T\d{2}:20$/);
    expect(gedCustomerMode(row)).toBeTrue();
    expect(gedCustomerMode({ GacOperationMode: 'reseller' })).toBeFalse();
  });

  it('compares requester and user ignoring case and dashes', () => {
    expect(normalizeUuid('AB-CD')).toBe('abcd');
    expect(
      documentDisposalRequestedBy(
        { RdcDisposalRequestedByUserUUID: '1234ABCD-0000' },
        '1234abcd0000',
      ),
    ).toBeTrue();
    expect(documentDisposalRequestedBy({ RdcDisposalRequestedByUserUUID: 'x' }, 'y')).toBeFalse();
  });

  it('hides the disposal decision from the requester and delete-type actions under hold', () => {
    const actions = documentRetentionRowActions({
      endpoint: () => 'ged/dossiers/d/documents',
      canManage: () => true,
      currentUserUuid: () => 'U-1',
      digitization: true,
    });
    const by = (key: string) => actions.find((a) => a.key === key)!;
    const requested = { RdcDisposalState: 'requested', RdcDisposalRequestedByUserUUID: 'u1' };
    expect(by('decide-disposal').visible!(requested)).toBeFalse();
    expect(
      by('decide-disposal').visible!({ ...requested, RdcDisposalRequestedByUserUUID: 'other' }),
    ).toBeTrue();
    expect(by('request-disposal').visible!({ RdcLegalHold: 1 })).toBeFalse();
    expect(by('release-hold').visible!({ RdcLegalHold: 1 })).toBeTrue();
    expect(by('request-disposal').visible!({ GacOperationMode: 'customer' })).toBeFalse();
    expect(
      by('decide-disposal').visible!({
        GacOperationMode: 'customer',
        RdcDisposalState: 'requested',
        RdcDisposalRequestedByUserUUID: 'other',
      }),
    ).toBeFalse();
  });

  it('validates retention months and maps API error codes', () => {
    expect(documentTypeRetentionMonths('')).toBeNull();
    expect(documentTypeRetentionMonths('24')).toBe(24);
    expect(documentTypeRetentionMonths('0')).toBeUndefined();
    expect(documentTypeRetentionMonths('1201')).toBeUndefined();
    expect(gedRetentionErrorMessage({ error: { code: 'DOCUMENT_LEGAL_HOLD' } })).toBe(
      'documents.retention.error.legalHold',
    );
    expect(gedRetentionErrorMessage({ error: { code: 'OTHER' } })).toBeNull();
  });
  it('reads the stored UTC digitization instant as UTC, so an unchanged save keeps it', () => {
    const shown = isoToLocalDateTime('2026-11-29 13:20:30');
    const expected = new Date(Date.UTC(2026, 10, 29, 13, 20, 30));
    const pad = (n: number) => String(n).padStart(2, '0');
    expect(shown).toBe(
      `${expected.getFullYear()}-${pad(expected.getMonth() + 1)}-${pad(expected.getDate())}T${pad(expected.getHours())}:${pad(expected.getMinutes())}`,
    );
  });
});
