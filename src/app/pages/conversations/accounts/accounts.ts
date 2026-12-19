import { quickCreateFor } from '../../../shared/crud/configurable-crud/quick-create';
import { revisionDeletePayloads } from '../../../shared/crud/configurable-crud/revision-delete';
import { Component, inject } from '@angular/core';
import { AuthService } from '../../../services/auth.service';
import { hasEffectivePermission } from '../../../core/guards/permission.guard';
import { conventionalResaleAccountRowActions } from '../../../shared/crud/configurable-crud/account-resale-actions';
import {
  CONFIGURABLE_CRUD_IMPORTS,
  ConfigurableCrudPageBase,
  ConfigurableCrudRecord,
} from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import { defineCrud } from '../../../shared/crud/configurable-crud/define-crud';
import { CONVERSATION_TICKET_MODES } from '../ticket-mode';

export const CONVERSATION_ACCOUNT_LOOKUP = {
  endpoint: 'conversations/accounts?status=1',
  uuidField: 'CvaUUID',
  labelField: 'CvaName',
  selectedLabelField: 'AccountName',
};

export function customerSelector() {
  return {
    key: 'RegCustomerRcuUUID',
    source: 'RegCustomerRcuUUID',
    label: 'Customer',
    type: 'search-select' as const,
    span: 1 as const,
    help: 'conversations.accountCustomerHelp',
    disabledWhen: ({ editing }: { editing: boolean }) => editing,
    remoteLookup: {
      endpoint: 'registry/customers?status=1',
      uuidField: 'CustomerUUID',
      labelField: 'Name',
      selectedLabelField: 'CustomerName',
    },
  };
}

export function conversationAccountActions(canManage: () => boolean) {
  return conventionalResaleAccountRowActions('conversations', 'Cva', 'Cam', canManage);
}

export function buildAccountColumns() {
  return [
    { id: 'name', field: 'CvaName', label: 'Name', kind: 'identity' as const },
    { id: 'customer', field: 'CustomerName', label: 'Customer' },
    { id: 'channels', field: 'TotalChannels', label: 'Channels', kind: 'number' as const },
    {
      id: 'conversations',
      field: 'TotalConversations',
      label: 'conversations.conversations',
      kind: 'number' as const,
    },
    {
      id: 'publication',
      field: 'CvaPortalEnabled',
      label: 'conversations.portalEnabled',
      kind: 'status' as const,
    },
    { id: 'status', field: 'CvaStatus', label: 'Status', kind: 'status' as const },
  ];
}

export const CONVERSATIONS_ACCOUNTS_CONFIG = defineCrud({
  endpoint: 'conversations/accounts',
  uuidField: 'CvaUUID',
  pageTitle: 'conversations.accounts',
  pageDescription: 'conversations.accountsDescription',
  createTitle: 'conversations.newAccount',
  editTitle: 'conversations.editAccount',
  serverSidePagination: true,
  bulkDelete: 'per-row',
  ...revisionDeletePayloads('CvaUUID', 'CvaRevision'),
  initialValues: {
    name: '',
    notes: '',
    RegCustomerRcuUUID: null,
    status: 1,
    ticketMode: 'always',
    ticketGreetingTemplate: null,
    defaultTeamUUID: null,
  },
  fields: [
    { key: 'name', source: 'CvaName', label: 'Name', required: true, span: 1 },
    { key: 'status', source: 'CvaStatus', label: 'Status', type: 'status', span: 1 },
    customerSelector(),
    {
      key: 'ticketMode',
      source: 'CvaTicketMode',
      label: 'conversations.ticketMode.label',
      type: 'search-select',
      options: CONVERSATION_TICKET_MODES,
      translateOptions: true,
      help: 'conversations.ticketMode.help',
      span: 1,
    },
    {
      key: 'ticketGreetingTemplate',
      source: 'CvaTicketGreetingTemplate',
      label: 'conversations.ticketGreeting.label',
      type: 'textarea',
      help: 'conversations.ticketGreeting.help',
      placeholder: 'conversations.ticketGreeting.placeholder',
      span: 4,
    },
    {
      key: 'defaultTeamUUID',
      source: 'CvaDefaultTeamStmUUID',
      quickCreate: quickCreateFor('SupportTeamStmUUID'),
      label: 'conversations.ticketDefaultTeam',
      type: 'search-select',
      remoteLookup: {
        endpoint: 'support/teams?status=1',
        uuidField: 'SupportTeamUUID',
        labelField: 'Name',
        selectedLabelField: 'TeamName',
      },
      span: 1,
    },
    {
      key: 'closeKeywords',
      source: 'CvaCloseKeywords',
      label: 'conversations.closeKeywords',
      help: 'conversations.closeKeywordsHelp',
      span: 1,
    },
    {
      key: 'closeMessageTemplate',
      source: 'CvaCloseMessageTemplate',
      label: 'conversations.closeMessageTemplate',
      help: 'conversations.closeMessageTemplateHelp',
      type: 'textarea',
      span: 4,
    },
    {
      key: 'inactivityWarnMinutes',
      source: 'CvaInactivityWarnMinutes',
      label: 'conversations.inactivityWarnMinutes',
      type: 'number',
      span: 1,
    },
    {
      key: 'inactivityCloseMinutes',
      source: 'CvaInactivityCloseMinutes',
      label: 'conversations.inactivityCloseMinutes',
      type: 'number',
      span: 1,
    },
    {
      key: 'inactivityWarnTemplate',
      source: 'CvaInactivityWarnTemplate',
      label: 'conversations.inactivityWarnTemplate',
      help: 'conversations.inactivityWarnTemplateHelp',
      type: 'textarea',
      span: 4,
    },
    {
      key: 'notes',
      source: 'CvaNotes',
      label: 'Notes',
      type: 'textarea',
      tab: 'notes',
      span: 4,
    },
    { key: 'revision', source: 'CvaRevision', label: 'documents.revision', hidden: true },
  ],
  payload: (values, editing) => ({
    CvaName: values['name'],
    CvaNotes: values['notes'] || null,
    RegCustomerRcuUUID: values['RegCustomerRcuUUID'] || null,
    CvaStatus: Number(values['status']),
    CvaTicketMode: values['ticketMode'] || 'always',
    CvaTicketGreetingTemplate: values['ticketGreetingTemplate'] || null,
    CvaDefaultTeamStmUUID: values['defaultTeamUUID'] || null,
    CvaCloseKeywords: values['closeKeywords'] ?? null,
    CvaCloseMessageTemplate: values['closeMessageTemplate'] ?? null,
    CvaInactivityWarnMinutes:
      values['inactivityWarnMinutes'] === '' || values['inactivityWarnMinutes'] == null
        ? null
        : Number(values['inactivityWarnMinutes']),
    CvaInactivityCloseMinutes:
      values['inactivityCloseMinutes'] === '' || values['inactivityCloseMinutes'] == null
        ? null
        : Number(values['inactivityCloseMinutes']),
    CvaInactivityWarnTemplate: values['inactivityWarnTemplate'] ?? null,
    ...(editing ? { CvaRevision: Number(values['revision']) } : {}),
  }),
  columns: buildAccountColumns(),
});

@Component({
  selector: 'app-conversations-accounts',
  standalone: true,
  imports: CONFIGURABLE_CRUD_IMPORTS,
  templateUrl: '../../../shared/crud/configurable-crud/configurable-crud-page.html',
  styleUrls: ['../../../shared/crud/configurable-crud/configurable-crud-page.scss'],
})
export class ConversationsAccountsPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  protected readonly accountConfig = CONVERSATIONS_ACCOUNTS_CONFIG;

  constructor() {
    const auth = inject(AuthService);
    const canManage = () =>
      hasEffectivePermission(auth.user()?.permissions ?? [], 'tenant.conversations.accounts.all');
    super({
      ...CONVERSATIONS_ACCOUNTS_CONFIG,
      rowActions: conversationAccountActions(canManage),
    });
  }
}
