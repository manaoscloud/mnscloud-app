import { Component } from '@angular/core';
import { revisionDeletePayloads } from '../../../shared/crud/configurable-crud/revision-delete';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';

export const CONVERSATION_CLOSE_REASONS_CONFIG = defineCrud({
  endpoint: 'conversations/close-reasons',
  uuidField: 'CcrUUID',
  pageTitle: 'conversations.closeReasons',
  pageDescription: 'conversations.closeReasonsDescription',
  createTitle: 'conversations.newCloseReason',
  editTitle: 'conversations.editCloseReason',
  serverSidePagination: true,
  ...revisionDeletePayloads('CcrUUID', 'CcrRevision'),
  initialValues: { code: '', name: '', sortOrder: 100, status: 1 },
  fields: [
    {
      key: 'code',
      source: 'CcrCode',
      label: 'conversations.closeReasonCode',
      required: true,
      span: 1,
    },
    { key: 'name', source: 'CcrName', label: 'Name', required: true, span: 1 },
    {
      key: 'sortOrder',
      source: 'CcrSortOrder',
      label: 'conversations.closeReasonOrder',
      type: 'number',
      span: 1,
    },
    { key: 'status', source: 'CcrStatus', label: 'Status', type: 'status', span: 1 },
    { key: 'revision', source: 'CcrRevision', label: 'documents.revision', hidden: true },
  ],
  payload: (values, editing) => ({
    CcrCode: values['code'],
    CcrName: values['name'],
    CcrSortOrder: Number(values['sortOrder'] ?? 100),
    CcrStatus: Number(values['status']),
    ...(editing ? { CcrRevision: Number(values['revision']) } : {}),
  }),
  columns: [
    {
      id: 'code',
      field: 'CcrCode',
      label: 'conversations.closeReasonCode',
      kind: 'identity' as const,
    },
    { id: 'name', field: 'CcrName', label: 'Name' },
    {
      id: 'sortOrder',
      field: 'CcrSortOrder',
      label: 'conversations.closeReasonOrder',
      kind: 'number' as const,
    },
    { id: 'status', field: 'CcrStatus', label: 'Status', kind: 'status' as const },
  ],
});

@Component({
  selector: 'app-conversations-close-reasons',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class ConversationsCloseReasonsPage extends ConfigurableCrudPageBase<
  ConfigurableCrudRecord
> {
  constructor() {
    super(CONVERSATION_CLOSE_REASONS_CONFIG);
  }
}
