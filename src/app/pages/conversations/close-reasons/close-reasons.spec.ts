import { CONVERSATION_CLOSE_REASONS_CONFIG } from './close-reasons';

describe('Conversation close reasons config', () => {
  it('uses the tenant close-reasons CRUD contract', () => {
    expect(CONVERSATION_CLOSE_REASONS_CONFIG.endpoint).toBe('conversations/close-reasons');
    expect(CONVERSATION_CLOSE_REASONS_CONFIG.uuidField).toBe('CcrUUID');
    expect(CONVERSATION_CLOSE_REASONS_CONFIG.pageTitle).toBe('conversations.closeReasons');
    expect(CONVERSATION_CLOSE_REASONS_CONFIG.serverSidePagination).toBe(true);
    expect(CONVERSATION_CLOSE_REASONS_CONFIG.fields.map((field) => field.key)).toEqual([
      'code',
      'name',
      'sortOrder',
      'status',
      'revision',
    ]);
  });

  it('sends revision only for updates and keeps the stable code', () => {
    expect(
      CONVERSATION_CLOSE_REASONS_CONFIG.payload?.(
        { code: 'customer_request', name: 'Customer request', sortOrder: 20, status: 1 },
        false,
      ),
    ).toEqual({
      CcrCode: 'customer_request',
      CcrName: 'Customer request',
      CcrSortOrder: 20,
      CcrStatus: 1,
    });
    expect(
      CONVERSATION_CLOSE_REASONS_CONFIG.payload?.(
        {
          code: 'other',
          name: 'Other',
          sortOrder: 100,
          status: 1,
          revision: 3,
        },
        true,
      ),
    ).toEqual(jasmine.objectContaining({ CcrCode: 'other', CcrRevision: 3 }));
  });
});
