import {
  documentAssistFormValues,
  documentFieldsWithSuggestion,
  documentRecordWithSuggestedType,
} from './document-ai-apply';

describe('document AI apply', () => {
  const suggestion = {
    title: ' Contrato ',
    documentTypeUUID: 'type-1',
    issueDate: '2026-01-02',
    expiryDate: '',
    summary: 's',
  };

  it('builds form values and skips blanks', () => {
    expect(documentAssistFormValues(suggestion)).toEqual({
      title: 'Contrato',
      RegDocumentTypeRdtUUID: 'type-1',
      issueDate: '2026-01-02',
    });
    expect(documentAssistFormValues({ documentTypeUUID: null })).toEqual({});
  });

  it('overrides only suggested fields', () => {
    const fields = documentFieldsWithSuggestion(
      [
        { key: 'title', label: 'Title' },
        { key: 'expiryDate', label: 'documents.expiryDate' },
      ],
      suggestion,
    );
    expect(fields[0].fromRecord?.('old', {})).toBe('Contrato');
    expect(fields[1].fromRecord).toBeUndefined();
  });

  it('shows the suggested type name instead of the stored one', () => {
    const record = { RdcUUID: 'd', RdtName: 'Old' };
    expect(
      documentRecordWithSuggestedType(record, {
        documentTypeUUID: 'type-1',
        documentType: 'Contrato',
      })['RdtName'],
    ).toBe('Contrato');
    expect(documentRecordWithSuggestedType(record, { documentTypeUUID: null })).toBe(record);
  });
});
