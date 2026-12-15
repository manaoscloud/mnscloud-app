import {
  buildPortalRequestDecisionPayload,
  formatPortalRequestAddress,
  formatPortalRequestContact,
  formatSubscriptionCurrentAddress,
  normalizePortalRequestRow,
  portalRequestStatusChipClass,
} from './portal-requests-dialog';

describe('ISP portal requests dialog helpers', () => {
  const translate = (key: string) => {
    if (key === 'isp.portalRequests.phoneLabel') return 'Telefone';
    if (key === 'isp.portalRequests.emailLabel') return 'E-mail';
    return key;
  };

  it('formats requested address payloads with and without complement and 8-digit zip', () => {
    expect(
      formatPortalRequestAddress({
        street: 'Rua das Flores',
        number: '120',
        complement: 'Bloco B',
        district: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        zip: '01001000',
      }),
    ).toBe('Rua das Flores, 120 (Bloco B) · Centro · São Paulo/SP · 01001-000');

    expect(
      formatPortalRequestAddress({
        street: 'Av. Brasil',
        number: '500',
        district: 'Jardins',
        city: 'Curitiba',
        state: 'PR',
        zip: '80010-000',
      }),
    ).toBe('Av. Brasil, 500 · Jardins · Curitiba/PR · 80010-000');

    expect(formatPortalRequestAddress({})).toBe('—');
  });

  it('formats current subscription address from IsbAddress* fields', () => {
    expect(
      formatSubscriptionCurrentAddress({
        IsbAddressStreet: 'Rua Antiga',
        IsbAddressNumber: '10',
        IsbAddressDistrict: 'Vila Nova',
        IsbAddressCity: 'Campinas',
        IsbAddressState: 'SP',
        IsbAddressZip: '13010000',
      }),
    ).toBe('Rua Antiga, 10 · Vila Nova · Campinas/SP · 13010-000');
  });

  it('formats contact payloads for phone, email, or both', () => {
    expect(formatPortalRequestContact({ phone: '11999990000' }, translate)).toBe(
      'Telefone: 11999990000',
    );
    expect(formatPortalRequestContact({ email: 'ana@example.com' }, translate)).toBe(
      'E-mail: ana@example.com',
    );
    expect(
      formatPortalRequestContact({ phone: '11999990000', email: 'ana@example.com' }, translate),
    ).toBe('Telefone: 11999990000 · E-mail: ana@example.com');
    expect(formatPortalRequestContact({}, translate)).toBe('—');
  });

  it('normalizes both camelCase and DB-style request rows including JSON string payloads', () => {
    const addressRow = normalizePortalRequestRow(
      {
        IsrUUID: 'req-1',
        IspSubscriptionIsbUUID: 'sub-1',
        IsbID: 'SUB-100',
        CustomerName: 'Maria Silva',
        IsrKind: 'address',
        IsrStatus: 'pending',
        PprCode: 'PRT-2026-001',
        IsrPayload: JSON.stringify({
          street: 'Rua Nova',
          number: '42',
          district: 'Centro',
          city: 'Belo Horizonte',
          state: 'MG',
          zip: '30110000',
        }),
        IsrDateCreated: '2026-12-15T10:00:00Z',
      },
      translate,
    );

    expect(addressRow.requestUUID).toBe('req-1');
    expect(addressRow.subscriptionUUID).toBe('sub-1');
    expect(addressRow.subscriptionID).toBe('SUB-100');
    expect(addressRow.customerName).toBe('Maria Silva');
    expect(addressRow.kind).toBe('address');
    expect(addressRow.status).toBe('pending');
    expect(addressRow.protocolCode).toBe('PRT-2026-001');
    expect(addressRow.requestedSummary).toBe('Rua Nova, 42 · Centro · Belo Horizonte/MG · 30110-000');

    const contactRow = normalizePortalRequestRow(
      {
        requestUUID: 'req-2',
        subscriptionUUID: 'sub-2',
        subscriptionID: 'SUB-200',
        customerName: 'João Souza',
        kind: 'contact',
        status: 'rejected',
        protocolCode: 'PRT-2026-002',
        requested: { email: 'joao@example.com' },
        decisionNote: 'E-mail inválido',
        dateCreated: '2026-12-15T11:00:00Z',
      },
      translate,
    );

    expect(contactRow.kind).toBe('contact');
    expect(contactRow.status).toBe('rejected');
    expect(contactRow.requestedSummary).toBe('E-mail: joao@example.com');
    expect(contactRow.decisionNote).toBe('E-mail inválido');
  });

  it('maps request statuses to chip classes', () => {
    expect(portalRequestStatusChipClass('pending')).toBe('chip-warning');
    expect(portalRequestStatusChipClass('approved')).toBe('chip-success');
    expect(portalRequestStatusChipClass('rejected')).toBe('chip-failed');
    expect(portalRequestStatusChipClass('other')).toBe('chip-skipped');
  });

  it('builds decision payloads omitting blank notes and trimming non-empty notes', () => {
    expect(buildPortalRequestDecisionPayload('approve', '')).toEqual({ decision: 'approve' });
    expect(buildPortalRequestDecisionPayload('reject', '   ')).toEqual({ decision: 'reject' });
    expect(buildPortalRequestDecisionPayload('reject', '  Endereço fora de cobertura  ')).toEqual({
      decision: 'reject',
      note: 'Endereço fora de cobertura',
    });
  });
});
