import { ConfigurableCrudOption } from '../../shared/crud/configurable-crud/configurable-crud-page-base';

export const CONVERSATION_TICKET_MODES = [
  { value: 'always', label: 'conversations.ticketMode.always' },
  { value: 'on_human_handoff', label: 'conversations.ticketMode.handoff' },
  { value: 'manual', label: 'conversations.ticketMode.manual' },
] as const satisfies readonly ConfigurableCrudOption[];

export const CONNECTION_TICKET_MODE_OPTIONS: readonly ConfigurableCrudOption[] = [
  { value: '', label: 'conversations.ticketMode.inherit' },
  ...CONVERSATION_TICKET_MODES,
];

export function ticketModeLabel(mode: unknown): string {
  return (
    CONVERSATION_TICKET_MODES.find((option) => option.value === mode)?.label ??
    'conversations.ticketMode.inherit'
  );
}
