import type {
  ConfigurableCrudField,
  ConfigurableCrudRecord,
} from '../../shared/crud/configurable-crud/configurable-crud-page-base';

/** AI suggestion returned by the document assist endpoint. */
export type DocumentAssistSuggestion = {
  title?: string | null;
  documentType?: string | null;
  documentTypeUUID?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  summary?: string | null;
  warning?: string | null;
};

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Form values the suggestion proposes, keyed by the document form field keys; blanks are omitted. */
export function documentAssistFormValues(
  suggestion: DocumentAssistSuggestion | null | undefined,
): Record<string, string> {
  const values: Record<string, string> = {};
  const title = text(suggestion?.title);
  const issueDate = text(suggestion?.issueDate);
  const expiryDate = text(suggestion?.expiryDate);
  const typeUUID = text(suggestion?.documentTypeUUID);
  if (title) values['title'] = title;
  if (issueDate) values['issueDate'] = issueDate;
  if (expiryDate) values['expiryDate'] = expiryDate;
  if (typeUUID) values['RegDocumentTypeRdtUUID'] = typeUUID;
  return values;
}

/**
 * Document form fields prefilled with the suggestion. The record still supplies every other value
 * (notes, status, revision) and the human saves; nothing is saved by the suggestion itself.
 */
export function documentFieldsWithSuggestion(
  fields: readonly ConfigurableCrudField[],
  suggestion: DocumentAssistSuggestion | null | undefined,
): ConfigurableCrudField[] {
  const values = documentAssistFormValues(suggestion);
  return fields.map((field) =>
    field.key in values
      ? {
          ...field,
          fromRecord: (_value: unknown, _row: ConfigurableCrudRecord) => values[field.key],
        }
      : field,
  );
}

/** Record shown by the apply form: the selected type label follows the suggested type. */
export function documentRecordWithSuggestedType(
  record: ConfigurableCrudRecord,
  suggestion: DocumentAssistSuggestion | null | undefined,
): ConfigurableCrudRecord {
  const typeUUID = text(suggestion?.documentTypeUUID);
  if (!typeUUID) return record;
  return { ...record, RdtName: text(suggestion?.documentType) || typeUUID };
}
