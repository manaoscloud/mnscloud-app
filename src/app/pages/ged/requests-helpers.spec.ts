import {
  gedRequestCancellable,
  gedRequestPayload,
  gedRequestState,
  gedRequestStateChipClass,
  gedRequestStateText,
} from './requests-helpers';

describe('GED requests helpers', () => {
  it('normalizes the state and labels it', () => {
    expect(gedRequestState({ GdrState: 'SUBMITTED' })).toBe('submitted');
    expect(gedRequestState({})).toBe('open');
    expect(gedRequestStateText({ GdrState: 'fulfilled' }, (k) => `[${k}]`)).toBe(
      '[ged.requests.state.fulfilled]',
    );
    expect(gedRequestStateChipClass({ GdrState: 'fulfilled' })).toBe('chip-success');
    expect(gedRequestStateChipClass({ GdrState: 'cancelled' })).toBe('chip-skipped');
  });

  it('cancels only open and submitted requests', () => {
    expect(gedRequestCancellable({ GdrState: 'open' })).toBeTrue();
    expect(gedRequestCancellable({ GdrState: 'submitted' })).toBeTrue();
    expect(gedRequestCancellable({ GdrState: 'fulfilled' })).toBeFalse();
    expect(gedRequestCancellable({ GdrState: 'cancelled' })).toBeFalse();
  });

  it('builds the create body without empty optionals', () => {
    expect(
      gedRequestPayload({
        accountUUID: 'a',
        typeUUID: 't',
        title: ' Contrato ',
        notes: ' ',
        dueDate: '',
      }),
    ).toEqual({ accountUUID: 'a', typeUUID: 't', title: 'Contrato' });
    expect(
      gedRequestPayload({
        accountUUID: 'a',
        typeUUID: 't',
        title: 'X',
        notes: 'n',
        dueDate: '2026-12-31T00:00:00',
      }),
    ).toEqual({ accountUUID: 'a', typeUUID: 't', title: 'X', notes: 'n', dueDate: '2026-12-31' });
  });
});
