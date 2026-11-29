import { documentAssistFormValues, documentFieldsWithSuggestion } from './document-ai-apply';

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
        { key: 'expiryDate', label: 'x' },
      ],
      suggestion,
    );
    expect(fields[0].fromRecord?.('old', {})).toBe('Contrato');
    expect(fields[1].fromRecord).toBeUndefined();
  });
});
