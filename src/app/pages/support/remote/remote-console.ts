import { clampTextScale, phoneTabDefault, PhoneTab, unseenAssistCount } from './remote-console-ux';
import { RemoteTextSizeComponent } from './remote-text-size';
import { NetworkDeviceType, shellDialectFor } from '../../network/network-options';
import {
  REMOTE_CONTEXT,
  REMOTE_PAGE_CONTEXT,
  remoteUiKey,
  remoteStreamHeaders,
  remotePreselection,
  RemoteLaunch,
  canRemote,
} from './remote-context';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ComponentType } from '@angular/cdk/portal';
import { Observable, firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { APP_BUILD_INFO } from '../../../app-build-info';
import {
  normalizeEnvironmentUUID,
  readStoredEnvironmentUUID,
} from '../../../core/environment/environment-context';
import { ApiService } from '../../../services/api.service';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { MnsDateTimePipe } from '../../../shared/date-time/date-time.pipe';
import { resolveApiUrl } from '../../../shared/runtime/app-runtime-config';
import {
  CrudDialogBinding,
  openCrudComponentDialog,
  openCrudTemplateDialog,
} from '../../../shared/dialog/crud-dialog.util';
import { ReportProblemButtonComponent } from '../../../shared/support-report-dialog/report-problem-button';
import { remoteLookups } from './remote-lookup';
import {
  NewSessionResult,
  PromptData,
  PromptResult,
  SupportRemoteNewDialogComponent,
  SupportRemotePromptDialogComponent,
  SupportRemoteLevelDialogComponent,
  SupportRemoteLevelResult,
} from './remote-dialogs';
import {
  REMOTE_EVENT_KINDS,
  REMOTE_MAX_TABS,
  RemoteEvent,
  RemoteEventFeed,
  RemoteRecord,
  RemoteSessionDetail,
  RemoteTerminalOpened,
  assistModeOf,
  initialDevice,
  deviceName,
  eventData,
  isClosed,
  lastSeq,
  mergeEvents,
  personName,
  pick,
  stateChipClass,
  credentialAboveEffectiveLevel,
  levelChangeReasonText,
  levelChangeErrorKey,
  levelChangePayload,
  permittedRemoteLevels,
  reconnectRemoteChannels,
  text,
  unwrap,
} from './remote-session';
import { DeviceConsoleChannel } from '../../network/devices/device-console-channel';
import { SupportRemoteTerminalComponent } from './remote-terminal';
import { MnsComposerInputDirective } from '../../../shared/composer/composer-input.directive';
import { RunbookRequest, SupportRemoteAssistantComponent } from './remote-assistant-panel';
import {
  RotateData,
  SupportRemoteProvisionDialogComponent,
  RunRunbookData,
  SupportRemoteRotateDialogComponent,
  SupportRemoteRunDialogComponent,
} from './remote-runbook-dialogs';
import { RemoteRunbookService, sessionLevelAllowsRotation, stepStatusKey } from './remote-runbook';
import {
  RemoteAssistService,
  assistRequestErrorKey,
  sessionCreateErrorText,
  sessionMode,
} from './remote-assistant';
import { DateTimeFormatService } from '../../../services/date-time-format.service';
import { ConfigurableCrudCollectionDialog } from '../../../shared/crud/configurable-crud/configurable-crud-collection-dialog';
import { ConfigurableCrudConfig } from '../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  SCOPE_PERMISSION,
  isAiAttached,
  perimeterDialogData,
  perimeterDialogSync,
  perimeterTableOf,
  sessionScope,
  skippedReasonKeys,
} from './remote-scope';

const EVENT_PAGE = 500;
/** Events that change the session itself: the header, members and devices are read again. */
const DETAIL_EVENTS = new Set([
  'device_added',
  'device_removed',
  'member_added',
  'member_removed',
  'transferred',
  'state',
  'closed',
  // The assistant run (AssistRunUUID) and the mode live on the session record.
  'ai_request',
  'ai_reply',
  'ai_error',
  // Scope, AI budget and AI stop live on the session record (and the device list) too.
  'scope_refreshed',
  'ai_device_attached',
  'ai_budget_raised',
  'ai_budget_exhausted',
  'ai_stopped',
  'level_changed',
  // An autonomous approval increments the session's autonomous change counter.
  'proposal_approved',
]);
/** Events that change the perimeter table (attached flag or eligibility). */
const PERIMETER_EVENTS = new Set([
  'scope_refreshed',
  'ai_device_attached',
  'device_added',
  'device_removed',
]);

type UiState = {
  /** Session shown last, and the device whose terminal is reattached on reload. */
  selected: string;
  devices: Record<string, string>;
  /** Sessions opened from the list that are not mine (supervision), kept as tabs. */
  extra: string[];
  /** Assistant panel open (per browser, all sessions). */
  assistant?: boolean;
  phoneTab?: PhoneTab;
  textScale?: number;
  /** Assistant column width in px (wide screens) and bottom sheet height in vh (narrow screens). */
  assistantWidth?: number;
  assistantHeight?: number;
  /** The assistant takes the wide column and the terminal a compact one. */
  assistantFocus?: boolean;
};

/** Limits of the assistant resize handle. */
export const ASSISTANT_WIDTH = { min: 300, max: 720, default: 400 } as const;
export const ASSISTANT_HEIGHT = { min: 40, max: 90, default: 70 } as const;

/** Event kinds that mean the technician is working with the assistant (keeps the terminal alive). */
const ASSIST_ACTIVITY_KINDS = new Set(['ai_request', 'ai_reply', 'ai_exec', 'ai_error']);
export function assistActivityMark(events: readonly { SreKind?: unknown; SreSeq?: unknown }[]) {
  let mark = 0;
  for (const event of events) {
    if (ASSIST_ACTIVITY_KINDS.has(String(event.SreKind)))
      mark = Math.max(mark, Number(event.SreSeq) || 0);
  }
  return mark;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0
    ? Math.min(max, Math.max(min, Math.round(number)))
    : fallback;
}

type TimelineItem = {
  seq: number;
  icon: string;
  key: string;
  params: Record<string, string>;
  text: string;
  date: string;
  /** Color of the icon circle: accent, warn, bad or neutral (empty). */
  tone: string;
};

const EVENT_TONES: Record<string, string> = {
  created: 'accent',
  connection_opened: 'accent',
  ai_request: 'accent',
  ai_reply: 'accent',
  runbook_started: 'accent',
  runbook_finished: 'accent',
  change_applied: 'accent',
  credential_rotated: 'accent',
  closed: 'accent',
  state: 'warn',
  proposal_created: 'warn',
  connection_closed: 'bad',
  ai_error: 'bad',
  change_failed: 'bad',
  change_blocked: 'bad',
  credential_rotation_failed: 'bad',
  scope_set: 'accent',
  ai_device_attached: 'accent',
  ai_budget_raised: 'accent',
  ai_budget_exhausted: 'warn',
  ai_stopped: 'warn',
  level_changed: 'accent',
};

const EVENT_ICONS: Record<string, string> = {
  created: 'add_circle',
  note: 'sticky_note_2',
  device_added: 'dns',
  device_removed: 'dns',
  connection_opened: 'terminal',
  connection_resumed: 'sync',
  connection_closed: 'link_off',
  observer_joined: 'visibility',
  transferred: 'swap_horiz',
  member_added: 'person_add',
  member_removed: 'person_remove',
  state: 'flag',
  summary: 'summarize',
  closed: 'task_alt',
  ai_request: 'smart_toy',
  ai_reply: 'smart_toy',
  ai_exec: 'manage_search',
  ai_error: 'error',
  proposal_created: 'lightbulb',
  proposal_approved: 'thumb_up',
  proposal_rejected: 'thumb_down',
  proposal_expired: 'timer_off',
  change_applied: 'check_circle',
  change_failed: 'error',
  change_rolled_back: 'undo',
  change_blocked: 'block',
  runbook_started: 'playlist_play',
  runbook_step: 'checklist',
  runbook_finished: 'playlist_add_check',
  credential_rotation_started: 'key',
  credential_rotated: 'vpn_key',
  credential_rotation_failed: 'key_off',
  scope_set: 'travel_explore',
  scope_refreshed: 'sync',
  ai_device_attached: 'add_link',
  ai_budget_raised: 'savings',
  ai_budget_exhausted: 'money_off',
  ai_stopped: 'stop_circle',
  level_changed: 'upgrade',
};

/**
 * Suporte › Remoto › Console: my open support sessions as tabs, each with its timeline (live by SSE,
 * polling as fallback), notes and actions on the left, and the device terminals on the right. The
 * terminal connection belongs to the session, not to the page: reloading reopens the same tabs and
 * reattaches through `POST .../terminal`.
 */
@Component({
  selector: 'app-support-remote-console',
  providers: [REMOTE_PAGE_CONTEXT, RemoteAssistService, RemoteRunbookService],
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    RemoteTextSizeComponent,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    ...MNS_MENU,
    MnsDateTimePipe,
    ReportProblemButtonComponent,
    SupportRemoteAssistantComponent,
    SupportRemoteTerminalComponent,
    MnsComposerInputDirective,
    TranslocoPipe,
  ],
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 16px 24px 24px;
        height: 100%;
        min-height: 0;
        box-sizing: border-box;
        color: var(--mat-sys-color-on-surface);
      }
      .page-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .page-title {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      h1 {
        margin: 0;
        font-size: 1.375rem;
        font-weight: 500;
      }
      .page-head p {
        margin: 0;
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.875rem;
      }
      /* Session tabs: a strip of pills; the selected one uses the theme container colors. */
      .tabs {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-wrap: wrap;
        padding: 6px;
        border-radius: 16px;
        background: var(--mat-sys-color-surface-container-low);
        border: 1px solid var(--mat-sys-color-outline-variant);
      }
      .tab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        padding: 0 14px;
        border-radius: 12px;
        border: 1px solid var(--mat-sys-color-outline-variant);
        background: transparent;
        color: var(--mat-sys-color-on-surface);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        max-width: 280px;
      }
      .tab:hover {
        background: var(--mat-sys-color-surface-container-high);
      }
      .tab.active {
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
        border-color: transparent;
      }
      .tab .name {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .tab-count {
        margin-left: auto;
        padding: 0 10px;
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.75rem;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
        background: var(--mat-sys-color-on-surface-variant);
      }
      .dot.chip-success {
        background: var(--mns-status-success);
      }
      .dot.chip-warning {
        background: var(--mns-status-warning);
      }
      .dot.chip-skipped {
        background: var(--mat-sys-color-on-surface-variant);
      }
      .empty-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        padding: 48px 24px;
        text-align: center;
        border-radius: 16px;
        background: var(--mat-sys-color-surface-container-high);
        border: 1px solid var(--mat-sys-color-outline-variant);
        color: var(--mat-sys-color-on-surface-variant);
      }
      .empty-icon {
        width: 64px;
        height: 64px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .empty-icon mat-icon {
        font-size: 30px;
        width: 30px;
        height: 30px;
      }
      .workspace {
        display: grid;
        grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
        gap: 16px;
        flex: 1 1 auto;
        min-height: 0;
      }
      /* The assistant width comes from the resize handle; the terminal keeps at least 280px. */
      .workspace.with-assistant {
        grid-template-columns:
          minmax(260px, 340px) minmax(280px, 1fr)
          clamp(300px, var(--assistant-width, 400px), max(300px, calc(100% - 640px)));
      }
      .workspace.with-assistant.assistant-focus {
        grid-template-columns: minmax(260px, 340px) minmax(280px, 360px) minmax(0, 1fr);
      }
      .panel.assistant {
        position: relative;
      }
      /* Drag handle on the left edge of the assistant (top edge on the bottom sheet). */
      .resize {
        position: absolute;
        top: 0;
        bottom: 0;
        left: -14px;
        width: 12px;
        cursor: col-resize;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
        z-index: 2;
        border-radius: 6px;
      }
      .resize::before {
        content: '';
        width: 4px;
        height: 48px;
        border-radius: 2px;
        background: var(--mat-sys-color-outline-variant);
      }
      .resize:hover::before,
      .resize:focus-visible::before,
      .resize.dragging::before {
        background: var(--mat-sys-color-primary);
      }
      .resize:focus-visible {
        outline: 2px solid var(--mat-sys-color-primary);
      }
      .workspace.assistant-focus .resize {
        display: none;
      }
      /* Narrow screens: the assistant is a bottom sheet over the page instead of a third column. */
      @media (max-width: 1280px) {
        .workspace.with-assistant,
        .workspace.with-assistant.assistant-focus {
          grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
        }
        .resize {
          top: 0;
          left: 0;
          right: 0;
          bottom: auto;
          width: auto;
          height: 14px;
          cursor: row-resize;
        }
        .resize::before {
          width: 48px;
          height: 4px;
        }
        .workspace.with-assistant > .assistant {
          position: fixed;
          left: auto;
          right: 12px;
          bottom: calc(12px + env(safe-area-inset-bottom));
          width: min(460px, calc(100vw - 24px));
          box-sizing: border-box;
          overflow: hidden;
          overscroll-behavior: contain;
          z-index: 20;
          height: var(--assistant-height, min(70vh, 640px));
          border-radius: 16px;
          box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.35);
        }
      }
      @media (max-width: 900px) {
        .workspace,
        .workspace.with-assistant {
          grid-template-columns: minmax(0, 1fr);
        }
        :host {
          padding: 12px 16px 16px;
          height: auto;
        }
        /* One column: the panels stack at their natural height instead of sharing the viewport. */
        .workspace {
          flex: none;
        }
        .panel {
          min-height: auto;
        }
        .resize {
          display: none;
        }
      }
      /* Each column is a platform card (same surface, radius and border as .app-card). */
      .panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
        min-width: 0;
        border-radius: 16px;
        padding: 16px 18px;
        background: var(--mat-sys-color-surface-container-high);
        border: 1px solid var(--mat-sys-color-outline-variant);
      }
      .session-head {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .session-head h2 {
        margin: 0;
        font-size: 1.125rem;
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .badges {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 10px;
        border-radius: 8px;
        font-size: 0.75rem;
        font-weight: 500;
        border: 1px solid var(--mat-sys-color-outline-variant);
      }
      .badge .dot {
        width: 8px;
        height: 8px;
      }
      .badge.scope-badge mat-icon,
      .chip .ai-attached {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .badge.scope-badge {
        max-width: 100%;
        background: var(--mat-sys-color-secondary-container);
        color: var(--mat-sys-color-on-secondary-container);
        border-color: transparent;
        overflow-wrap: anywhere;
        height: auto;
        min-height: 26px;
      }
      .chip .ai-attached {
        color: var(--mat-sys-color-tertiary);
      }
      .people {
        display: flex;
        flex-direction: column;
        gap: 4px;
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.8125rem;
      }
      .people span {
        display: flex;
        align-items: center;
        gap: 8px;
        overflow-wrap: anywhere;
      }
      .people mat-icon {
        flex: none;
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .title-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
      }
      .title-row .meta {
        flex: none;
        font-size: 0.75rem;
      }
      .badge.chip-warning {
        background: var(--mns-note-container);
        color: var(--mns-on-note-container);
        border-color: transparent;
      }
      .session-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 14px;
        border-radius: 18px;
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
      }
      .pill mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .pill.tonal {
        border: none;
        background: var(--mat-sys-color-surface-container-highest);
        color: var(--mat-sys-color-on-surface);
      }
      .pill.tonal.on {
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .pill.outline {
        padding: 0 10px 0 14px;
        border: 1px solid var(--mat-sys-color-outline, var(--mat-sys-color-on-surface-variant));
        background: transparent;
        color: var(--mat-sys-color-on-surface);
      }
      .pill:focus-visible {
        outline: 2px solid var(--mat-sys-color-primary);
        outline-offset: 2px;
      }
      .divider {
        height: 1px;
        flex: none;
        background: var(--mat-sys-color-outline-variant);
      }
      .section-label {
        font-size: 0.6875rem;
        font-weight: 500;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--mat-sys-color-on-surface-variant);
      }
      .meta {
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.8125rem;
        overflow-wrap: anywhere;
      }
      .timeline {
        list-style: none;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        flex: 1 1 auto;
        min-height: 160px;
        max-height: 60vh;
        display: flex;
        flex-direction: column;
      }
      .timeline li {
        display: flex;
        gap: 12px;
      }
      .rail {
        display: flex;
        flex-direction: column;
        align-items: center;
        flex: none;
      }
      .rail::after {
        content: '';
        width: 2px;
        flex: 1 1 auto;
        min-height: 10px;
        background: var(--mat-sys-color-outline-variant);
      }
      .timeline li:last-child .rail::after {
        background: transparent;
      }
      .ev-icon {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-color-surface-container-highest);
        color: var(--mat-sys-color-on-surface-variant);
      }
      .ev-icon mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .ev-icon.accent {
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .ev-icon.warn {
        background: var(--mns-note-container);
        color: var(--mns-on-note-container);
      }
      .ev-icon.bad {
        background: var(--mat-sys-color-error-container);
        color: var(--mat-sys-color-on-error-container);
      }
      .timeline .body {
        min-width: 0;
        padding: 4px 0 12px;
        font-size: 0.8125rem;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }
      .timeline .when {
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.75rem;
      }
      .timeline .note {
        white-space: pre-wrap;
        margin-top: 4px;
        padding: 6px 10px;
        border-radius: 8px;
        background: var(--mns-note-container);
        color: var(--mns-on-note-container);
      }
      /* Device tabs of the session; the remove control sits inside the selected pill. */
      .chips {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 6px 0 12px;
        border-radius: 10px;
        border: 1px solid var(--mat-sys-color-outline-variant);
        cursor: pointer;
        background: transparent;
        color: var(--mat-sys-color-on-surface);
        font-weight: 500;
        max-width: 100%;
        box-sizing: border-box;
      }
      .chip:not(:has(.remove)) {
        padding-right: 12px;
      }
      .chip.active {
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
        border-color: transparent;
      }
      .chip mat-icon {
        flex: none;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .chip .label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .chip .remove {
        --mat-icon-button-state-layer-size: 26px;
        width: 26px;
        height: 26px;
        padding: 0;
        color: inherit;
      }
      .chip .remove mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
      .empty {
        color: var(--mat-sys-color-on-surface-variant);
        padding: 24px 8px;
        text-align: center;
      }
      .device-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      .device-actions button {
        background: var(--mat-sys-color-surface-container-highest);
        color: var(--mat-sys-color-on-surface);
        border-color: transparent;
      }
      .credential-warning {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        width: 100%;
        padding: 8px 12px;
        border-radius: 8px;
        background: var(--mns-note-container);
        color: var(--mns-on-note-container);
      }
      .credential-warning mat-icon {
        flex: none;
      }
      .closed-banner {
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--mat-sys-color-surface-container-highest);
      }
    `,
    /* Phone layout (< 600px): full-screen tabs; kept apart from the base styles. */
    `
      .workspace.phone-workspace {
        position: fixed;
        inset: 0;
        height: 100dvh;
        z-index: 100;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 0;
        padding: env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left);
        background: var(--mat-sys-color-surface);
        overflow: hidden;
      }
      .phone-bar {
        height: 56px;
        flex: none;
        display: flex;
        align-items: center;
        padding: 0 4px;
      }
      .phone-title {
        flex: 1;
        min-width: 0;
      }
      .phone-title strong {
        display: block;
        font-size: 17px;
        font-weight: 500;
      }
      .phone-title small {
        display: block;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .phone-title .dot {
        display: inline-block;
        margin-right: 4px;
      }
      .phone-nav {
        flex: none;
        display: flex;
        padding: 6px 0 calc(6px + env(safe-area-inset-bottom));
        background: var(--mat-sys-color-surface-container);
      }
      .phone-nav button {
        flex: 1;
        min-height: 56px;
        border: 0;
        background: transparent;
        color: var(--mat-sys-color-on-surface-variant);
        font: inherit;
        font-size: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        position: relative;
        cursor: pointer;
      }
      .phone-nav .nav-pill {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 56px;
        height: 32px;
        border-radius: 16px;
      }
      .phone-nav [aria-pressed='true'] {
        color: var(--mat-sys-color-on-surface);
        font-weight: 500;
      }
      .phone-nav [aria-pressed='true'] .nav-pill {
        background: color-mix(in srgb, var(--mat-sys-color-primary) 18%, transparent);
        color: var(--mat-sys-color-primary);
      }
      .reply-count {
        position: absolute;
        top: 0;
        left: calc(50% + 10px);
        border-radius: 10px;
        padding: 1px 5px;
        background: var(--mat-sys-color-error);
        color: var(--mat-sys-color-on-error);
      }
      .workspace.phone-workspace > .panel {
        position: relative;
        inset: auto;
        width: auto;
        height: auto;
        flex: 1;
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
        border: 0;
        border-radius: 0;
        box-shadow: none;
        padding: 12px 16px;
        background: var(--mat-sys-color-surface);
      }
      .workspace.phone-workspace > .assistant {
        overflow: hidden;
        padding: 4px 0 8px;
      }
      .workspace.phone-workspace > .phone-hidden {
        display: none;
      }
      .phone-workspace .resize {
        display: none;
      }
      @media (min-width: 600px) and (max-width: 900px) {
        .resize {
          display: flex;
        }
      }
      /* Phone: device chips and device actions are single swipeable rows (no visible scrollbars),
         bleeding to the screen edges like a native chip bar; the terminal takes the rest. */
      .phone-workspace .chips,
      .phone-workspace .device-actions {
        flex: none;
        flex-wrap: nowrap;
        overflow-x: auto;
        overflow-y: hidden;
        touch-action: pan-x;
        overscroll-behavior-x: contain;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
        -webkit-overflow-scrolling: touch;
        margin: 0 -16px;
        padding: 2px 16px;
        scroll-padding: 0 16px;
      }
      .phone-workspace .chips::-webkit-scrollbar,
      .phone-workspace .device-actions::-webkit-scrollbar {
        display: none;
      }
      .phone-workspace .chips > *,
      .phone-workspace .device-actions > * {
        flex: none;
        scroll-snap-align: start;
      }
      .phone-workspace .chips > .meta {
        flex: 1 0 100%;
        white-space: normal;
      }
      .phone-workspace .chips:has(> .meta) {
        flex-wrap: wrap;
        overflow-x: visible;
      }
      .phone-workspace .device-actions > .meta {
        display: none;
      }
      .phone-workspace .device-actions button {
        height: 36px;
        border-radius: 18px;
      }
      .phone-workspace .chip {
        max-width: 75vw;
        height: 36px;
        border-radius: 18px;
      }
      .phone-workspace .chip.active {
        background: color-mix(in srgb, var(--mat-sys-color-primary) 14%, transparent);
        color: var(--mat-sys-color-on-surface);
        border-color: color-mix(in srgb, var(--mat-sys-color-primary) 40%, transparent);
      }
      .phone-workspace .chip.active mat-icon:first-child {
        color: var(--mat-sys-color-primary);
      }
      .workspace.phone-workspace > .panel.terminal-panel {
        overflow: hidden;
        gap: 8px;
        padding-bottom: 0;
      }
      .reply-card {
        position: absolute;
        bottom: 72px;
        left: 12px;
        right: 12px;
        z-index: 2;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 8px;
        border-radius: 16px;
        background: var(--mat-sys-color-surface-container-high);
        box-shadow: 0 4px 16px color-mix(in srgb, var(--mat-sys-color-on-surface) 24%, transparent);
      }
      .reply-card span {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 14px;
      }
    `,
  ],
  template: `
    <header class="page-head">
      <div class="page-title">
        <h1>{{ 'support.remote.console.title' | transloco }}</h1>
        <p>{{ 'support.remote.console.description' | transloco }}</p>
      </div>
      <mns-report-problem-button />
    </header>
    <nav class="tabs" role="tablist" [attr.aria-label]="'support.remote.console.title' | transloco">
      @for (tab of tabs(); track tab['SrsUUID']) {
        <button
          type="button"
          class="tab"
          role="tab"
          [class.active]="tab['SrsUUID'] === selected()"
          [attr.aria-selected]="tab['SrsUUID'] === selected()"
          (click)="select(text(tab['SrsUUID']))"
        >
          <span
            class="dot"
            [class]="stateChip(tab['SrsState'])"
            [matTooltip]="'support.remote.state.' + tab['SrsState'] | transloco"
          ></span>
          <span class="name">{{ tab['SrsTitle'] }}</span>
        </button>
      }
      <button
        mat-stroked-button
        type="button"
        [disabled]="tabs().length >= maxTabs || !canWrite()"
        (click)="createSession()"
      >
        <mat-icon>add</mat-icon>
        {{ 'support.remote.new.button' | transloco }}
      </button>
      @if (tabs().length) {
        <span class="tab-count">{{
          'support.remote.console.tabCount' | transloco: { count: tabs().length, max: maxTabs }
        }}</span>
      }
    </nav>
    @if (!loading() && !tabs().length) {
      <div class="empty-card">
        <span class="empty-icon"><mat-icon>terminal</mat-icon></span>
        <span>{{ 'support.remote.console.empty' | transloco }}</span>
        <button mat-flat-button type="button" [disabled]="!canWrite()" (click)="createSession()">
          <mat-icon>add</mat-icon>
          {{ 'support.remote.new.button' | transloco }}
        </button>
      </div>
    }
    @if (session(); as current) {
      <div
        class="workspace"
        [class.phone-workspace]="phone()"
        [style.height]="phone() && phoneHeight() ? phoneHeight() + 'px' : null"
        [style.top]="phone() ? phoneTop() + 'px' : null"
        [class.with-assistant]="assistantOpen()"
        [class.assistant-focus]="assistantOpen() && assistantFocus()"
        [style.--assistant-width]="assistantWidth() + 'px'"
        [style.--assistant-height]="assistantHeight() + 'vh'"
      >
        @if (phone()) {
          <header class="phone-bar">
            <a
              mat-icon-button
              [routerLink]="['/' + context.base + '/sessions']"
              [attr.aria-label]="'support.remote.phone.back' | transloco"
              ><mat-icon>arrow_back</mat-icon></a
            >
            <div class="phone-title">
              <strong>{{ 'support.remote.phone.tabs.' + phoneTab() | transloco }}</strong><small
                ><span class="dot" [class]="stateChip(current['SrsState'])"></span
                >{{ current['SrsTitle'] }} ·
                {{ 'support.remote.state.' + current['SrsState'] | transloco }}</small
              >
            </div>
            <mns-remote-text-size [value]="textScale()" (valueChange)="setTextScale($event)" />
            <button
              mat-icon-button
              type="button"
              [matMenuTriggerFor]="actions"
              [attr.aria-label]="'support.remote.actions' | transloco"
            >
              <mat-icon>more_vert</mat-icon>
            </button>
          </header>
        }
        <section
          class="panel"
          [class.phone-hidden]="phone() && phoneTab() !== 'session'"
          [attr.aria-label]="'support.remote.timeline' | transloco"
        >
          <div class="session-head">
            <div class="title-row">
              <h2>{{ current['SrsTitle'] }}</h2>
              @if (openedAgo(); as ago) {
                <span class="meta">{{ ago.key | transloco: ago.params }}</span>
              }
            </div>
            <div class="badges">
              <span class="badge" [class]="'badge ' + stateChip(current['SrsState'])">
                <span class="dot" [class]="stateChip(current['SrsState'])"></span>
                {{ 'support.remote.state.' + current['SrsState'] | transloco }}
              </span>
              <span class="badge">{{
                ('support.remote.level.' + effectiveLevel()) | transloco
              }}</span>
              <span class="badge">{{
                'support.remote.console.modeBadge'
                  | transloco: { mode: ('support.remote.ai.mode.' + mode() | transloco) }
              }}</span>
              @if (scope().scoped) {
                <span
                  class="badge scope-badge"
                  [matTooltip]="
                    scope().snapshotAt
                      ? ('support.remote.scope.snapshotAt'
                        | transloco
                          : { date: (scope().snapshotAt | mnsDateTime: 'short' : 'short') })
                      : ''
                  "
                >
                  <mat-icon>travel_explore</mat-icon>
                  {{ scopeLabel() }}
                </span>
              }
            </div>
            <div class="people">
              <span
                ><mat-icon>person_outline</mat-icon
                >{{
                  'support.remote.console.technician' | transloco: { name: technicianName() }
                }}</span
              >
              @if (customerText()) {
                <span
                  ><mat-icon>apartment</mat-icon
                  >{{
                    'support.remote.console.customer' | transloco: { name: customerText() }
                  }}</span
                >
              }
            </div>
            <div class="session-actions">
              <button
                type="button"
                class="pill tonal"
                [class.on]="assistantOpen()"
                [attr.aria-pressed]="assistantOpen()"
                (click)="toggleAssistant()"
                [matTooltip]="'support.remote.ai.toggle' | transloco"
              >
                <mat-icon>auto_awesome</mat-icon>
                {{ 'support.remote.ai.title' | transloco }}
              </button>
              @if (scope().scoped) {
                <button
                  type="button"
                  class="pill outline perimeter-toggle"
                  aria-haspopup="dialog"
                  (click)="openPerimeter()"
                  [matTooltip]="'support.remote.scope.perimeterHelp' | transloco"
                >
                  <mat-icon>travel_explore</mat-icon>
                  {{ 'support.remote.scope.perimeter' | transloco }}
                </button>
              }
              <button
                type="button"
                class="pill outline"
                [matMenuTriggerFor]="actions"
                [attr.aria-label]="'support.remote.actions' | transloco"
              >
                {{ 'support.remote.actions.short' | transloco }}
                <mat-icon>expand_more</mat-icon>
              </button>
            </div>
            <mat-menu #actions="matMenu" class="mns-menu mns-menu-compact">
              @if (canWatch()) {
                <button mat-menu-item mnsMenuItem type="button" (click)="watch()">
                  <mat-icon>visibility</mat-icon>
                  <span>{{ 'support.remote.action.watch' | transloco }}</span>
                </button>
              }
              @if (canTransfer()) {
                <button mat-menu-item mnsMenuItem type="button" (click)="transfer()">
                  <mat-icon>swap_horiz</mat-icon>
                  <span>{{ 'support.remote.action.transfer' | transloco }}</span>
                </button>
              }
              @if (canMembers()) {
                <button mat-menu-item mnsMenuItem type="button" (click)="addSupervisor()">
                  <mat-icon>person_add</mat-icon>
                  <span>{{ 'support.remote.action.addSupervisor' | transloco }}</span>
                </button>
              }
              @if (isTechnician()) {
                @if (canChangeLevel()) {
                  <button mat-menu-item mnsMenuItem type="button" (click)="changeLevel()">
                    <mat-icon>upgrade</mat-icon>
                    <span>{{ 'support.remote.action.changeLevel' | transloco }}</span>
                  </button>
                }
                <button mat-menu-item mnsMenuItem type="button" (click)="addDevice()">
                  <mat-icon>dns</mat-icon>
                  <span>{{ 'support.remote.action.addDevice' | transloco }}</span>
                </button>
                @if (canRefreshScope()) {
                  <button mat-menu-item mnsMenuItem type="button" (click)="refreshScope()">
                    <mat-icon>sync</mat-icon>
                    <span>{{ 'support.remote.scope.refresh' | transloco }}</span>
                  </button>
                }
                <button mat-menu-item mnsMenuItem type="button" (click)="toggleWaiting()">
                  <mat-icon>hourglass_empty</mat-icon>
                  <span>{{
                    (current['SrsState'] === 'waiting_customer'
                      ? 'support.remote.action.resume'
                      : 'support.remote.action.waitCustomer'
                    ) | transloco
                  }}</span>
                </button>
                <button mat-menu-item mnsMenuItem type="button" (click)="closeSession()">
                  <mat-icon>task_alt</mat-icon>
                  <span>{{ 'support.remote.action.close' | transloco }}</span>
                </button>
              }
            </mat-menu>
          </div>
          <div class="divider"></div>
          <div class="section-label">{{ 'support.remote.timeline.short' | transloco }}</div>
          @if (feedMode() === 'polling') {
            <div class="meta">{{ 'support.remote.feed.polling' | transloco }}</div>
          }
          <ul class="timeline" aria-live="polite">
            @for (item of timeline(); track item.seq) {
              <li>
                <div class="rail">
                  <span class="ev-icon" [class]="item.tone"
                    ><mat-icon>{{ item.icon }}</mat-icon></span
                  >
                </div>
                <div class="body">
                  <div>{{ item.key | transloco: item.params }}</div>
                  @if (item.text) {
                    <div class="note" data-report-mask>{{ item.text }}</div>
                  }
                  <div class="when">{{ item.date | mnsDateTime: 'short' : 'medium' }}</div>
                </div>
              </li>
            }
          </ul>
          @if (!closed() && canWrite()) {
            <div class="mns-composer">
              <label class="mns-composer-label" [for]="'remote-note-' + text(current['SrsUUID'])">{{
                'support.remote.note.label' | transloco
              }}</label>
              <div class="mns-composer-box">
                <div class="mns-composer-row">
                  <textarea
                    mnsComposerInput
                    [id]="'remote-note-' + text(current['SrsUUID'])"
                    maxlength="4000"
                    [placeholder]="'support.remote.note.placeholderShort' | transloco"
                    [ngModel]="note()"
                    (ngModelChange)="note.set($event)"
                    (composerSend)="sendNote()"
                  ></textarea>
                  <button
                    class="mns-composer-send"
                    type="button"
                    [disabled]="!note().trim()"
                    (click)="sendNote()"
                    [matTooltip]="'support.remote.note.send' | transloco"
                    [attr.aria-label]="'support.remote.note.send' | transloco"
                  >
                    <mat-icon>send</mat-icon>
                  </button>
                </div>
              </div>
              <div class="mns-composer-foot">
                <span>{{ 'composer.hint' | transloco }}</span>
                @if (note().length >= 3200) {
                  <span class="mns-composer-count">{{ note().length }} / 4000</span>
                }
              </div>
            </div>
          }
        </section>
        <section
          class="panel terminal-panel"
          [class.phone-hidden]="phone() && phoneTab() !== 'terminal'"
          [attr.aria-label]="'support.remote.terminal' | transloco"
        >
          <div class="chips">
            @for (device of devices(); track device['NetworkDeviceNwdUUID']) {
              <span
                class="chip"
                role="button"
                tabindex="0"
                [class.active]="device['NetworkDeviceNwdUUID'] === activeDevice()"
                [attr.aria-pressed]="device['NetworkDeviceNwdUUID'] === activeDevice()"
                (click)="openDevice(text(device['NetworkDeviceNwdUUID']))"
                (keydown.enter)="openDevice(text(device['NetworkDeviceNwdUUID']))"
              >
                <mat-icon>terminal</mat-icon>
                <span class="label">{{ name(device) }}</span>
                @if (aiAttached(device)) {
                  <mat-icon
                    class="ai-attached"
                    [attr.aria-label]="'support.remote.scope.attachedByAi' | transloco"
                    [matTooltip]="
                      'support.remote.scope.attachedByAiReason'
                        | transloco: { reason: text(device['SrdAttachReason']) || '—' }
                    "
                    >smart_toy</mat-icon
                  >
                }
                @if (isTechnician() && !closed()) {
                  <button
                    mat-icon-button
                    type="button"
                    class="remove"
                    [attr.aria-label]="'support.remote.device.remove' | transloco"
                    [matTooltip]="'support.remote.device.remove' | transloco"
                    (click)="removeDevice(device, $event)"
                  >
                    <mat-icon>close</mat-icon>
                  </button>
                }
              </span>
            }
            @if (isTechnician() && !closed()) {
              <button mat-button type="button" (click)="addDevice()">
                <mat-icon>add</mat-icon>
                {{ 'support.remote.device.add' | transloco }}
              </button>
            }
            @if (!devices().length) {
              <span class="meta">{{ 'support.remote.device.none' | transloco }}</span>
            }
          </div>
          @if (isTechnician() && !closed() && activeDevice()) {
            <div class="device-actions">
              <span class="meta">{{ 'support.remote.device.actions' | transloco }}</span>
              @if (
                can('tenant.support.remote.runbooks.run') && can('tenant.network.devices.console')
              ) {
                <button mat-stroked-button type="button" (click)="runRunbook()">
                  <mat-icon>checklist</mat-icon>
                  {{ 'support.remote.runbooks.action.run' | transloco }}
                </button>
              }
              @if (
                can('tenant.network.devices.credentials.rotate') &&
                can('tenant.network.devices.console')
              ) {
                <button mat-stroked-button type="button" (click)="rotatePassword()">
                  <mat-icon>key</mat-icon>
                  {{ 'support.remote.runbooks.action.rotate' | transloco }}
                </button>
                @if (this.levelCredentialAvailable()) {
                  <button mat-stroked-button type="button" (click)="rotatePassword(true)">
                    <mat-icon>person_add</mat-icon>
                    {{ 'support.remote.runbooks.provision.title' | transloco }}
                  </button>
                }
              }
              @if (credentialWarning(); as warning) {
                <div class="credential-warning" role="status">
                  <mat-icon>warning</mat-icon>
                  <span>{{ 'support.remote.credentialLevelWarning' | transloco }}</span>
                  @if (effectiveLevel() === 'n3') {
                    <button mat-button type="button" (click)="rotatePassword(true)">
                      {{ 'support.remote.runbooks.provision.title' | transloco }}
                    </button>
                  }
                </div>
              }
            </div>
          }
          @if (closed()) {
            <div class="closed-banner">{{ 'support.remote.closedBanner' | transloco }}</div>
          } @else if (terminalKey(); as key) {
            @for (k of [key]; track k) {
              <mns-support-remote-terminal
                [sessionUUID]="text(current['SrsUUID'])"
                [deviceUUID]="activeDevice()"
                [deviceName]="activeDeviceName()"
                [fontScale]="textScale()"
                [keysBar]="phone()"
                (opened)="terminalOpened($event)"
                (closed)="terminalClosed($event)"
              />
            }
          } @else if (devices().length) {
            <div class="empty">{{ 'support.remote.device.pick' | transloco }}</div>
          }
          @if (
            phone() &&
            phoneTab() === 'terminal' &&
            unseenReplies() &&
            replyMark() > dismissedReply()
          ) {
            <div class="reply-card" role="status">
              <mat-icon>auto_awesome</mat-icon
              ><span>{{ 'support.remote.phone.newReply' | transloco }}</span
              ><button mat-button type="button" (click)="setPhoneTab('assistant')">
                {{ 'support.remote.phone.view' | transloco }}</button
              ><button
                mat-icon-button
                type="button"
                (click)="dismissedReply.set(replyMark())"
                [attr.aria-label]="'support.remote.phone.dismiss' | transloco"
              >
                <mat-icon>close</mat-icon>
              </button>
            </div>
          }
        </section>
        @if (phone() || assistantOpen()) {
          <section
            class="panel assistant"
            [class.phone-hidden]="phone() && phoneTab() !== 'assistant'"
            [attr.aria-label]="'support.remote.ai.title' | transloco"
          >
            <div
              class="resize"
              role="separator"
              tabindex="0"
              [attr.aria-orientation]="narrow() ? 'horizontal' : 'vertical'"
              [attr.aria-label]="'support.remote.ai.resize' | transloco"
              [attr.aria-valuemin]="narrow() ? ASSISTANT_HEIGHT.min : ASSISTANT_WIDTH.min"
              [attr.aria-valuemax]="narrow() ? ASSISTANT_HEIGHT.max : ASSISTANT_WIDTH.max"
              [attr.aria-valuenow]="narrow() ? assistantHeight() : assistantWidth()"
              [matTooltip]="'support.remote.ai.resizeHelp' | transloco"
              [class.dragging]="resizing()"
              (pointerdown)="startResize($event)"
              (dblclick)="resetAssistantSize()"
              (keydown)="resizeByKey($event)"
            ></div>
            <mns-support-remote-assistant
              [compact]="phone()"
              [textScale]="textScale()"
              (textScaleChange)="setTextScale($event)"
              [focusMode]="assistantFocus()"
              (focusToggled)="toggleAssistantFocus()"
              [sessionUUID]="text(current['SrsUUID'])"
              [session]="current"
              [events]="events()"
              [technician]="isTechnician()"
              [devices]="devices()"
              [effectiveLevel]="effectiveLevel()"
              [canStop]="canStopAi()"
              [canRaiseBudget]="canRaiseBudget()"
              [canAssist]="canAssist()"
              [canConsole]="can('tenant.network.devices.console')"
              [canRun]="
                can('tenant.support.remote.runbooks.run') && can('tenant.network.devices.console')
              "
              (runbookRequested)="runRunbook($event)"
              [closed]="closed()"
              (sessionChanged)="reloadDetail()"
              (closeRequested)="toggleAssistant()"
            />
          </section>
        }
        @if (phone()) {
          <nav class="phone-nav" [attr.aria-label]="'support.remote.console.title' | transloco">
            @for (tab of phoneTabs; track tab.id) {
              <button
                type="button"
                [attr.aria-pressed]="phoneTab() === tab.id"
                (click)="setPhoneTab(tab.id)"
              >
                <span class="nav-pill"
                  ><mat-icon>{{ tab.icon }}</mat-icon></span
                >{{ 'support.remote.phone.tabs.' + tab.id | transloco }}
                @if (tab.id === 'assistant' && unseenReplies()) {
                  <span class="reply-count">{{ unseenReplies() }}</span>
                }
              </button>
            }
          </nav>
        }
      </div>
    }
  `,
})
export class SupportRemoteConsolePage {
  readonly context = inject(REMOTE_CONTEXT);
  readonly lookups = remoteLookups(this.context);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(SnackbarService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);

  readonly maxTabs = REMOTE_MAX_TABS;
  readonly text = text;
  readonly stateChip = stateChipClass;
  readonly name = deviceName;

  readonly loading = signal(true);
  readonly tabs = signal<RemoteRecord[]>([]);
  readonly selected = signal('');
  readonly detail = signal<RemoteSessionDetail | null>(null);
  readonly events = signal<RemoteEvent[]>([]);
  readonly feedMode = signal<'live' | 'polling'>('live');
  readonly activeDevice = signal('');
  readonly terminalLevels = signal<Record<string, { effective?: string; credential?: string }>>({});
  private readonly terminalChannels = new Set<DeviceConsoleChannel>();
  readonly note = signal('');
  readonly assistantOpen = signal(false);
  readonly ASSISTANT_WIDTH = ASSISTANT_WIDTH;
  readonly ASSISTANT_HEIGHT = ASSISTANT_HEIGHT;
  readonly assistantWidth = signal<number>(ASSISTANT_WIDTH.default);
  readonly assistantHeight = signal<number>(ASSISTANT_HEIGHT.default);
  readonly assistantFocus = signal(false);
  readonly resizing = signal(false);
  /** Narrow screens: the assistant is a bottom sheet resized by height. */
  readonly narrow = signal(false);
  readonly phone = signal(false);
  readonly phoneHeight = signal<number | null>(null);
  readonly phoneTop = signal(0);
  readonly phoneTab = signal<PhoneTab>('terminal');
  readonly textScale = signal(100);
  // The existing assistant toggle is available to every session viewer (asking is separately gated).
  readonly phoneTabs: readonly { id: PhoneTab; icon: string }[] = [
    { id: 'session', icon: 'forum' },
    { id: 'terminal', icon: 'terminal' },
    { id: 'assistant', icon: 'auto_awesome' },
  ];
  private readonly seenReplies = signal<Record<string, number>>({});
  private readonly loadedReplyHistory = new Set<string>();
  readonly dismissedReply = signal(0);
  readonly replyMark = computed(() =>
    Math.max(
      0,
      ...this.events()
        .filter((e) => e.SreKind === 'ai_reply' || e.SreKind === 'ai_error')
        .map((e) => Number(e.SreSeq) || 0),
    ),
  );
  readonly unseenReplies = computed(() =>
    unseenAssistCount(this.events(), this.seenReplies()[this.selected()] ?? 0),
  );

  setPhoneTab(tab: PhoneTab) {
    this.phoneTab.set(tab);
    this.saveUi({ phoneTab: tab });
  }
  setTextScale(value: number) {
    const scale = clampTextScale(value);
    this.textScale.set(scale);
    this.saveUi({ textScale: scale });
  }
  private readonly terminalRef = viewChild(SupportRemoteTerminalComponent);
  /** Last assistant event seen per session: a newer one keeps the device terminal from idling. */
  private assistMark = { session: '', seq: 0 };

  readonly session = computed(() => this.detail()?.session ?? null);
  readonly devices = computed(() => this.detail()?.devices ?? []);
  readonly members = computed(() => this.detail()?.members ?? []);
  readonly closed = computed(() => isClosed(this.session()));
  readonly currentLevel = computed(() => text(this.session()?.['SrsLevel']) || 'n1');
  readonly effectiveLevel = computed(
    () => this.terminalLevels()[this.activeDevice()]?.effective || this.currentLevel(),
  );
  readonly credentialWarning = computed(() => {
    const levels = this.terminalLevels()[this.activeDevice()];
    if (!levels?.effective || !levels.credential) return null;
    return credentialAboveEffectiveLevel(levels.effective, levels.credential) ? levels : null;
  });
  readonly isTechnician = computed(
    () => this.detail()?.myRole === 'technician' && !this.closed() && this.canWrite(),
  );
  readonly permittedLevels = computed(() =>
    permittedRemoteLevels(this.auth.user()?.permissions ?? []),
  );
  readonly canChangeLevel = computed(() => this.isTechnician() && this.permittedLevels().length > 0);
  readonly terminalKey = computed(() => {
    const session = text(this.session()?.['SrsUUID']);
    return session && this.activeDevice() ? `${session}:${this.activeDevice()}` : '';
  });
  readonly activeDeviceName = computed(() => {
    const device = this.devices().find(
      (item) => text(item['NetworkDeviceNwdUUID']) === this.activeDevice(),
    );
    return device ? deviceName(device) : '';
  });
  readonly technicianName = computed(
    () =>
      pick(this.session(), 'TechnicianName', 'SrsTechnicianName') ||
      this.memberName(this.session()?.['SrsTechnicianUUID']),
  );
  readonly customerText = computed(() =>
    this.context.platform ? '' : pick(this.session(), 'CustomerName', 'RegCustomerName'),
  );
  readonly mode = computed(() => sessionMode(this.session()));
  readonly scope = computed(() => sessionScope(this.session()));
  readonly aiAttached = isAiAttached;
  /** Scope chip text: kind plus the customer or group it covers. */
  readonly scopeLabel = computed(() => {
    const scope = this.scope();
    const kind = this.transloco.translate(`support.remote.scope.kind.${scope.kind}`);
    const target =
      scope.kind === 'group'
        ? scope.groupName
        : scope.kind === 'customer'
          ? pick(this.session(), 'CustomerName', 'RegCustomerName')
          : '';
    return target ? `${kind}: ${target}` : kind;
  });
  /** Bumped by perimeter events: a new config reloads the table. */
  private readonly perimeterVersion = signal(0);
  /**
   * Read-only perimeter of the session scope, searched and paged by the API (`query`). It depends
   * only on the session UUID, whether it is scoped and the perimeter version: session reloads
   * (AI replies, budget...) keep the same table, its page and its search. It opens in a wide
   * collection dialog (`openPerimeter`), which reloads on perimeter events while it is open.
   */
  readonly perimeterTable = perimeterTableOf(
    this.context.base,
    () => this.session(),
    () => this.perimeterVersion(),
    // Catalog label of the adapter (MikroTik RouterOS), read when the cell renders.
    (code) => this.deviceTypes().find((type) => type.code === text(code))?.label ?? text(code),
  );
  /** Open perimeter dialog and the table config it shows. */
  private perimeterDialog: {
    binding: CrudDialogBinding;
    config: ConfigurableCrudConfig;
  } | null = null;
  private readonly dates = inject(DateTimeFormatService);
  /** Minute clock for "aberta há"; started in the constructor, stopped on destroy. */
  private readonly now = signal(Date.now());
  readonly openedAgo = computed(() => {
    const created = this.dates.toEpoch(text(this.session()?.['SrsDateCreated']) || null);
    if (!created || this.closed()) return null;
    const minutes = Math.max(0, Math.floor((this.now() - created) / 60000));
    if (minutes < 1) return { key: 'support.remote.console.openedNow', params: {} };
    if (minutes < 60)
      return { key: 'support.remote.console.openedMinutes', params: { n: minutes } };
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return { key: 'support.remote.console.openedHours', params: { n: hours } };
    return { key: 'support.remote.console.openedDays', params: { n: Math.floor(hours / 24) } };
  });
  readonly timeline = computed<TimelineItem[]>(() => {
    const events = this.events();
    // Runbook name per run, from its runbook_started event (steps and the end repeat only the run id).
    const names = new Map<string, string>();
    for (const event of events) {
      if (event.SreKind !== 'runbook_started') continue;
      const data = eventData(event);
      names.set(text(data['runUUID']), text(data['name']));
    }
    return events.map((e) => this.toItem(e, names));
  });

  private readonly assist = inject(RemoteAssistService);
  private feed: RemoteEventFeed | null = null;
  private detailTimer: ReturnType<typeof setTimeout> | undefined;
  private loadSequence = 0;
  private destroyed = false;

  /** True once the page is gone or a newer load replaced this one (checked after every await). */
  private stale(ticket = this.loadSequence): boolean {
    return this.destroyed || ticket !== this.loadSequence;
  }

  private readonly runbooks = inject(RemoteRunbookService);
  readonly deviceTypes = signal<NetworkDeviceType[]>([]);
  readonly levelCredentialAvailable = computed(() => {
    const device = this.devices().find(
      (d) => text(d['NetworkDeviceNwdUUID']) === this.activeDevice(),
    );
    if (!device || !sessionLevelAllowsRotation(this.session())) return false;
    const dialect = shellDialectFor(
      this.deviceTypes().find(
        (t) => t.code === pick(device, 'NwdVendorType', 'NetworkDeviceVendorType'),
      ),
      pick(device, 'NwdOsVersion', 'NetworkDeviceOsVersion'),
    );
    return dialect === 'routeros' || dialect === 'vrp';
  });

  constructor() {
    void this.runbooks
      .deviceTypes()
      .then((types) => this.deviceTypes.set(types))
      .catch(() => {});
    const clock = setInterval(() => this.now.set(Date.now()), 60000);
    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
      this.destroyed = true;
      this.loadSequence += 1;
      this.feed?.stop();
      this.feed = null;
      clearTimeout(this.detailTimer);
    });
    effect(() => {
      const uuid = this.selected();
      untracked(() => void this.openSession(uuid));
    });
    const saved = this.ui();
    this.assistantOpen.set(saved.assistant === true);
    this.phoneTab.set(phoneTabDefault(saved));
    this.textScale.set(clampTextScale(saved.textScale ?? 100));
    const phoneMedia =
      typeof matchMedia === 'function' ? matchMedia('(max-width: 599.98px)') : null;
    if (phoneMedia) {
      this.phone.set(phoneMedia.matches);
      const changed = (event: MediaQueryListEvent) => this.phone.set(event.matches);
      phoneMedia.addEventListener('change', changed);
      this.destroyRef.onDestroy(() => phoneMedia.removeEventListener('change', changed));
    }
    const viewport = window.visualViewport;
    if (viewport) {
      const resized = () => {
        this.phoneHeight.set(viewport.height);
        this.phoneTop.set(viewport.offsetTop);
      };
      resized();
      viewport.addEventListener('resize', resized);
      viewport.addEventListener('scroll', resized);
      this.destroyRef.onDestroy(() => {
        viewport.removeEventListener('resize', resized);
        viewport.removeEventListener('scroll', resized);
      });
    }
    effect(() => {
      document.documentElement.classList.toggle(
        'remote-phone-active',
        this.phone() && !!this.session(),
      );
    });
    this.destroyRef.onDestroy(() =>
      document.documentElement.classList.remove('remote-phone-active'),
    );
    effect(() => {
      const uuid = this.selected();
      const mark = this.replyMark();
      if (this.phone() ? this.phoneTab() === 'assistant' : this.assistantOpen()) {
        untracked(() =>
          this.seenReplies.update((seen) => ({ ...seen, [uuid]: Math.max(seen[uuid] ?? 0, mark) })),
        );
      }
    });
    this.assistantWidth.set(
      clampNumber(
        saved.assistantWidth,
        ASSISTANT_WIDTH.min,
        ASSISTANT_WIDTH.max,
        ASSISTANT_WIDTH.default,
      ),
    );
    this.assistantHeight.set(
      clampNumber(
        saved.assistantHeight,
        ASSISTANT_HEIGHT.min,
        ASSISTANT_HEIGHT.max,
        ASSISTANT_HEIGHT.default,
      ),
    );
    this.assistantFocus.set(saved.assistantFocus === true);
    const media = typeof matchMedia === 'function' ? matchMedia('(max-width: 1280px)') : null;
    if (media) {
      this.narrow.set(media.matches);
      const onMedia = (event: MediaQueryListEvent) => this.narrow.set(event.matches);
      media.addEventListener('change', onMedia);
      inject(DestroyRef).onDestroy(() => media.removeEventListener('change', onMedia));
    }
    // Work in the assistant (questions, device queries, replies) counts as terminal activity, so the
    // console of the open device does not close as idle while the technician reads and asks.
    effect(() => {
      const session = this.selected();
      const mark = assistActivityMark(this.events());
      untracked(() => {
        const previous = this.assistMark;
        this.assistMark = { session, seq: mark };
        if (previous.session === session && mark > previous.seq) this.terminalRef()?.activity();
      });
    });
    // The open perimeter dialog follows the console table: a perimeter event reloads it, another
    // session (or one without scope) closes it.
    effect(() => {
      const table = this.perimeterTable();
      untracked(() => this.syncPerimeterDialog(table));
    });
    this.destroyRef.onDestroy(() => this.perimeterDialog?.binding.ref.close());
    void this.init();
  }

  /** Opens the read-only perimeter of the scoped session in a wide collection dialog. */
  async openPerimeter(): Promise<void> {
    const config = this.perimeterTable();
    if (!config || this.perimeterDialog) return;
    const binding = openCrudTemplateDialog(
      this.dialog,
      ConfigurableCrudCollectionDialog,
      ['crud-form-dialog', 'crud-collection-dialog'],
      { data: { ...perimeterDialogData(config), requestApi: this.api } },
    );
    const opened = { binding, config };
    this.perimeterDialog = opened;
    try {
      await firstValueFrom(binding.ref.afterClosed());
    } finally {
      binding.stop();
      if (this.perimeterDialog === opened) this.perimeterDialog = null;
    }
  }

  private syncPerimeterDialog(table: ConfigurableCrudConfig | null): void {
    const open = this.perimeterDialog;
    if (!open) return;
    const action = perimeterDialogSync(open.config, table);
    if (action === 'close') {
      open.binding.ref.close();
    } else if (action === 'reload' && table) {
      open.config = table;
      (
        open.binding.ref.componentInstance as ConfigurableCrudCollectionDialog | null
      )?.refreshList();
    }
  }

  // ------------------------------------------------------------------ permissions (UX only)

  can(permission: string): boolean {
    return canRemote(this.context.platform, this.auth.user()?.permissions ?? [], permission);
  }
  canWrite = () => this.can('tenant.support.remote.sessions.write');
  /** Chat with the AI copilot: the session technician who also holds the assist permission. */
  canAssist = () => this.isTechnician() && this.can('tenant.support.remote.assist');
  private canSupervise = () => this.can('tenant.support.remote.sessions.supervise');
  private isMember(): boolean {
    const me = this.auth.user()?.uuid;
    return this.members().some((m) => text(m['SrmUserUUID']) === me);
  }
  canWatch = () =>
    this.detail()?.myRole === 'supervisor' &&
    this.canSupervise() &&
    !this.closed() &&
    !this.isMember() &&
    text(this.session()?.['SrsTechnicianUUID']) !== this.auth.user()?.uuid;
  canTransfer = () =>
    !this.closed() && (this.isTechnician() || (this.canSupervise() && this.canWrite()));
  canMembers = () => !this.closed() && (this.isTechnician() || this.canSupervise());
  /** Supervising viewer of this session (not the technician). */
  private isSupervising = () =>
    this.detail()?.myRole === 'supervisor' && this.canSupervise() && !this.closed();
  /** "Parar IA": the technician or a supervisor of the session. */
  canStopAi = () => this.isTechnician() || this.isSupervising();
  /** "Ampliar orçamento": technician or supervisor, also with the scope permission. */
  canRaiseBudget = () => this.canStopAi() && this.can(SCOPE_PERMISSION);
  /** "Atualizar escopo": only the technician of a scoped session, with the scope permission. */
  canRefreshScope = () => this.isTechnician() && this.scope().scoped && this.can(SCOPE_PERMISSION);

  // ------------------------------------------------------------------ tabs and persistence

  private ui(): UiState {
    try {
      const key = this.uiKey();
      if (!key) return { selected: '', devices: {}, extra: [] };
      const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<UiState>;
      return {
        selected: text(raw.selected),
        devices: raw.devices && typeof raw.devices === 'object' ? raw.devices : {},
        extra: Array.isArray(raw.extra) ? raw.extra.map(text) : [],
        assistant: raw.assistant === true,
        phoneTab: phoneTabDefault(raw),
        textScale: clampTextScale(raw.textScale ?? 100),
        assistantWidth: Number(raw.assistantWidth) || undefined,
        assistantHeight: Number(raw.assistantHeight) || undefined,
        assistantFocus: raw.assistantFocus === true,
      };
    } catch {
      return { selected: '', devices: {}, extra: [] };
    }
  }

  private saveUi(patch: Partial<UiState>) {
    try {
      const key = this.uiKey();
      if (!key) return;
      localStorage.setItem(key, JSON.stringify({ ...this.ui(), ...patch }));
    } catch {
      // storage unavailable: the tabs still come from the API
    }
  }

  /** Per user and tenant, so another account never inherits the open terminals. */
  private uiKey(): string {
    const user = this.auth.user()?.uuid;
    if (!user) return '';
    if (this.context.platform) return remoteUiKey(this.context, user, null);
    // Same resolution as ApiService.currentEnvironmentUUID: stored selection first.
    const env =
      readStoredEnvironmentUUID() ?? normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID);
    return remoteUiKey(this.context, user, env);
  }

  private async init() {
    const requested = text(this.route.snapshot.queryParamMap.get('session'));
    await this.loadTabs(requested);
    this.loading.set(false);
    const launch = remotePreselection(this.context, this.route.snapshot.queryParamMap);
    if (!this.destroyed && !requested && (launch.ticket || launch.device) && this.canWrite()) {
      await this.createSession(launch);
    }
  }

  async loadTabs(preferred = '') {
    let items: RemoteRecord[] = [];
    try {
      const response = await this.api.get<unknown>(
        `${this.context.base}/sessions?scope=mine&state=open&limit=${REMOTE_MAX_TABS}&offset=0`,
        { silent: true },
      );
      items = unwrap<{ items?: RemoteRecord[] }>(response)?.items ?? [];
    } catch {
      if (!this.destroyed) this.tabs.set([]);
      return;
    }
    if (this.destroyed) return;
    const known = new Set(items.map((s) => text(s['SrsUUID'])));
    // Sessions opened from the list (supervision of someone else's session) stay as tabs.
    const wanted = [...new Set([...this.ui().extra, preferred].filter(Boolean))].filter(
      (uuid) => !known.has(uuid),
    );
    const extra: string[] = [];
    for (const uuid of wanted) {
      if (items.length >= REMOTE_MAX_TABS) break;
      try {
        const response = await this.api.get<unknown>(`${this.context.base}/sessions/${uuid}`, {
          silent: true,
        });
        if (this.destroyed) return;
        const found = unwrap<RemoteSessionDetail>(response)?.session;
        if (found && (!isClosed(found) || uuid === preferred)) {
          items.push(found);
          extra.push(uuid);
        }
      } catch {
        // gone or no longer visible: the tab is dropped
      }
    }
    if (this.destroyed) return;
    this.saveUi({ extra });
    this.tabs.set(items);
    const remembered = this.ui().selected;
    const pick = [preferred, this.selected(), remembered]
      .filter(Boolean)
      .find((uuid) => items.some((s) => text(s['SrsUUID']) === uuid));
    const next = pick ?? (items[0] ? text(items[0]['SrsUUID']) : '');
    if (next !== this.selected()) this.selected.set(next);
    else if (!next) this.detail.set(null);
  }

  select(uuid: string) {
    if (uuid === this.selected()) return;
    this.saveUi({ selected: uuid });
    this.selected.set(uuid);
  }

  // ------------------------------------------------------------------ session loading

  private async openSession(uuid: string) {
    const ticket = ++this.loadSequence;
    this.feed?.stop();
    this.feed = null;
    this.events.set([]);
    this.dismissedReply.set(0);
    this.activeDevice.set('');
    if (!uuid) {
      this.detail.set(null);
      return;
    }
    await this.reloadDetail(uuid);
    if (this.stale(ticket)) return;
    let all: RemoteEvent[] = [];
    try {
      for (;;) {
        const response = await this.api.get<unknown>(
          `${this.context.base}/sessions/${uuid}/events?after=${lastSeq(all)}&limit=${EVENT_PAGE}`,
          { silent: true },
        );
        const page = unwrap<{ items?: RemoteEvent[] }>(response)?.items ?? [];
        all = mergeEvents(all, page);
        if (this.stale(ticket)) return;
        if (page.length < EVENT_PAGE) break;
      }
    } catch {
      // the feed below still delivers what follows
    }
    if (this.stale(ticket)) return;
    // Loading history is not a new reply; retain the mark when revisiting this session.
    if (!this.loadedReplyHistory.has(uuid)) {
      this.seenReplies.update((seen) => ({ ...seen, [uuid]: lastSeq(all) }));
      this.loadedReplyHistory.add(uuid);
    }
    this.events.set(all);
    this.startFeed(uuid, lastSeq(all));
    // The technician lands on a terminal: the one open last in this browser, else the first device
    // of the session (added at creation, from a ticket or on another computer). A supervisor never
    // auto-opens one.
    const device = initialDevice(
      this.devices().map((d) => text(d['NetworkDeviceNwdUUID'])),
      this.ui().devices[uuid],
      this.detail()?.myRole === 'technician' && !this.closed(),
    );
    if (device) this.activeDevice.set(device);
  }

  async reloadDetail(uuid = this.selected()) {
    if (!uuid) return;
    try {
      const response = await this.api.get<unknown>(`${this.context.base}/sessions/${uuid}`, {
        silent: true,
      });
      const detail = unwrap<RemoteSessionDetail>(response);
      if (this.destroyed || uuid !== this.selected() || !detail?.session) return;
      this.detail.set({
        session: detail.session,
        devices: detail.devices ?? [],
        members: detail.members ?? [],
        myRole: detail.myRole === 'technician' ? 'technician' : 'supervisor',
      });
      this.tabs.update((tabs) =>
        tabs.map((tab) => (text(tab['SrsUUID']) === uuid ? { ...tab, ...detail.session } : tab)),
      );
    } catch {
      // keep the last detail; the next event reloads it
    }
  }

  private startFeed(uuid: string, after: number) {
    if (this.destroyed) return;
    const url = `${this.context.base}/sessions/${uuid}/events/stream`;
    this.feed = new RemoteEventFeed({
      after,
      openStream: (seq, signal) => this.openStream(url, seq, signal),
      poll: async (seq) => {
        const response = await this.api.get<unknown>(
          `${this.context.base}/sessions/${uuid}/events?after=${seq}&limit=${EVENT_PAGE}`,
          { silent: true },
        );
        return unwrap<{ items?: RemoteEvent[] }>(response)?.items ?? [];
      },
      onEvents: (incoming) => {
        if (this.destroyed || uuid !== this.selected()) return;
        this.events.update((current) => mergeEvents(current, incoming));
        if (incoming.some((e) => DETAIL_EVENTS.has(e.SreKind))) this.scheduleDetail(uuid);
        if (incoming.some((e) => PERIMETER_EVENTS.has(e.SreKind))) {
          this.perimeterVersion.update((version) => version + 1);
        }
      },
      onMode: (mode) => {
        if (!this.destroyed) this.feedMode.set(mode);
      },
      onGone: () => this.dropTab(uuid),
    });
    this.feed.start();
  }

  /** SSE by fetch: the session cookie and headers of the HTTP layer, never a token in the URL. */
  private openStream(endpoint: string, after: number, signal: AbortSignal): Promise<Response> {
    const environment = this.context.platform
      ? null
      : (readStoredEnvironmentUUID() ??
        normalizeEnvironmentUUID(this.auth.user()?.EnvironmentUUID));
    const headers = remoteStreamHeaders(
      this.context,
      `${APP_BUILD_INFO.product}/${APP_BUILD_INFO.version}`,
      this.auth.sessionBootstrapToken(),
      environment,
    );
    return fetch(resolveApiUrl(`${endpoint}?after=${after}`), {
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal,
    });
  }

  private scheduleDetail(uuid: string) {
    clearTimeout(this.detailTimer);
    this.detailTimer = setTimeout(() => {
      if (this.destroyed) return;
      void this.reloadDetail(uuid);
      void this.refreshTabsQuietly();
    }, 300);
  }

  /** The session is gone or hidden from this user (401/403/404): its tab is dropped. */
  private dropTab(uuid: string) {
    if (this.destroyed) return;
    this.tabs.update((tabs) => tabs.filter((tab) => text(tab['SrsUUID']) !== uuid));
    this.saveUi({ extra: this.ui().extra.filter((item) => item !== uuid) });
    if (this.selected() === uuid) {
      const next = this.tabs()[0];
      this.selected.set(next ? text(next['SrsUUID']) : '');
    }
  }

  private async refreshTabsQuietly() {
    const detail = this.detail();
    await this.loadTabs();
    if (this.destroyed) return;
    // A closed or transferred-away session leaves the tabs: the page moves to the next one.
    if (
      detail &&
      !this.tabs().some((s) => text(s['SrsUUID']) === this.selected()) &&
      this.selected()
    ) {
      this.selected.set(this.tabs()[0] ? text(this.tabs()[0]['SrsUUID']) : '');
    }
  }

  toggleAssistantFocus() {
    const focus = !this.assistantFocus();
    this.assistantFocus.set(focus);
    this.saveUi({ assistantFocus: focus });
  }

  resetAssistantSize() {
    if (this.narrow()) {
      this.assistantHeight.set(ASSISTANT_HEIGHT.default);
      this.saveUi({ assistantHeight: ASSISTANT_HEIGHT.default });
    } else {
      this.assistantWidth.set(ASSISTANT_WIDTH.default);
      this.saveUi({ assistantWidth: ASSISTANT_WIDTH.default });
    }
  }

  /** Arrow keys move the handle 20px (2vh on the bottom sheet). */
  resizeByKey(event: KeyboardEvent) {
    const narrow = this.narrow();
    const keys: Record<string, number> = narrow
      ? { ArrowUp: 2, ArrowDown: -2 }
      : { ArrowLeft: 20, ArrowRight: -20 };
    const step = keys[event.key];
    if (step === undefined) return;
    event.preventDefault();
    if (narrow) this.setAssistantHeight(this.assistantHeight() + step, true);
    else this.setAssistantWidth(this.assistantWidth() + step, true);
  }

  startResize(event: PointerEvent) {
    if (event.button !== 0 || this.assistantFocus()) return;
    const handle = event.currentTarget as HTMLElement;
    const narrow = this.narrow();
    const start = narrow ? event.clientY : event.clientX;
    const startSize = narrow ? this.assistantHeight() : this.assistantWidth();
    const viewport = window.innerHeight || 1;
    handle.setPointerCapture?.(event.pointerId);
    this.resizing.set(true);
    event.preventDefault();
    const move = (ev: PointerEvent) => {
      if (narrow)
        this.setAssistantHeight(startSize + ((start - ev.clientY) / viewport) * 100, false);
      else this.setAssistantWidth(startSize + (start - ev.clientX), false);
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.resizing.set(false);
      this.saveUi(
        narrow
          ? { assistantHeight: this.assistantHeight() }
          : { assistantWidth: this.assistantWidth() },
      );
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  private setAssistantWidth(value: number, save: boolean) {
    const width = clampNumber(
      value,
      ASSISTANT_WIDTH.min,
      ASSISTANT_WIDTH.max,
      ASSISTANT_WIDTH.default,
    );
    this.assistantWidth.set(width);
    if (save) this.saveUi({ assistantWidth: width });
  }

  private setAssistantHeight(value: number, save: boolean) {
    const height = clampNumber(
      value,
      ASSISTANT_HEIGHT.min,
      ASSISTANT_HEIGHT.max,
      ASSISTANT_HEIGHT.default,
    );
    this.assistantHeight.set(height);
    if (save) this.saveUi({ assistantHeight: height });
  }

  toggleAssistant() {
    if (this.phone()) {
      this.setPhoneTab('assistant');
      return;
    }
    const open = !this.assistantOpen();
    this.assistantOpen.set(open);
    this.saveUi({ assistant: open });
  }

  refreshAfterOpen() {
    this.scheduleDetail(this.selected());
  }

  terminalOpened(opened: RemoteTerminalOpened) {
    const channel = this.terminalRef();
    if (channel) this.terminalChannels.add(channel.channel);
    this.terminalLevels.update((levels) => ({
      ...levels,
      [this.activeDevice()]: {
        effective: opened.effectiveLevel || undefined,
        credential: opened.credentialSupportLevel || undefined,
      },
    }));
    this.refreshAfterOpen();
  }

  terminalClosed(channel: DeviceConsoleChannel) {
    this.terminalChannels.delete(channel);
  }

  // ------------------------------------------------------------------ timeline text

  private memberName(uuid: unknown): string {
    const id = text(uuid);
    if (!id) return '';
    const me = this.auth.user();
    if (me?.uuid === id) return `${me.firstName ?? ''} ${me.lastName ?? ''}`.trim() || me.email;
    const session = this.session();
    if (text(session?.['SrsTechnicianUUID']) === id) {
      const known = pick(session, 'TechnicianName', 'SrsTechnicianName');
      if (known) return known;
    }
    const member = this.members().find((m) => text(m['SrmUserUUID']) === id);
    return personName(member) || id.slice(0, 8);
  }

  private toItem(event: RemoteEvent, runNames: ReadonlyMap<string, string>): TimelineItem {
    const data = eventData(event);
    const device = this.devices().find(
      (d) => text(d['NetworkDeviceNwdUUID']) === text(event.NetworkDeviceNwdUUID),
    );
    const params: Record<string, string> = {
      actor: text(event.ActorName).trim() || this.memberName(event.SreActorUUID) || '—',
      device:
        text(event.DeviceName).trim() ||
        (device ? deviceName(device) : text(event.NetworkDeviceNwdUUID).slice(0, 8)),
      from: this.memberName(data['from']),
      to: this.memberName(data['to']),
      title: text(data['title'] ?? event.SreText),
      name:
        text(data['name'] ?? (data['runbook'] as Record<string, unknown> | undefined)?.['name']) ||
        (runNames.get(text(data['runUUID'])) ?? ''),
      number: Number.isFinite(Number(data['step'])) ? String(Number(data['step']) + 1) : '',
      username: text(data['username']),
      status: '',
      reason: '',
      used: text(data['creditsUsed']),
      budget: text(data['budgetCredits'] ?? data['budget']),
      scope: '',
    };
    if (event.SreKind === 'ai_device_attached') {
      params['device'] = text(data['deviceName']).trim() || params['device'];
    } else if (event.SreKind === 'ai_budget_raised') {
      params['from'] = text(data['from']) || '—';
      params['to'] = text(data['to']);
    } else if (event.SreKind === 'scope_set') {
      params['scope'] = this.transloco.translate(
        `support.remote.scope.kind.${sessionScope({ SrsScopeKind: data['scopeKind'] }).kind}`,
      );
      params['budget'] = text(data['budgetCredits']) || '—';
    } else if (event.SreKind === 'level_changed') {
      params['from'] = text(data['from'])
        ? this.transloco.translate(`support.remote.level.${text(data['from'])}`)
        : '—';
      params['to'] = text(data['to'])
        ? this.transloco.translate(`support.remote.level.${text(data['to'])}`)
        : '—';
      params['reason'] = levelChangeReasonText(data);
    }
    if (event.SreKind === 'runbook_step') {
      params['status'] = this.transloco.translate(stepStatusKey(data['status']));
    } else if (event.SreKind === 'runbook_finished') {
      const finished = text(data['status']);
      params['status'] = finished
        ? this.transloco.translate(`support.remote.runbooks.run.status.${finished}`)
        : '';
    }
    // Events without an actor (idle timer, gateway) are the platform's own.
    if (!text(event.ActorName).trim() && !text(event.SreActorUUID)) {
      params['actor'] = this.transloco.translate('support.remote.actor.system');
    }
    const known = (REMOTE_EVENT_KINDS as readonly string[]).includes(event.SreKind);
    // A 'state' event with `mode` is the assistant mode switch, not a session state.
    const assistMode = assistModeOf(event);
    const modeChange = assistMode !== '';
    const modeReason = text(data['reason']);
    const autonomousStopped =
      modeChange && assistMode === 'copilot' && text(data['from']) === 'autonomous';
    const kind = modeChange
      ? autonomousStopped
        ? 'modeAutonomousStopped'
        : 'mode'
      : event.SreKind === 'runbook_step' && Number(data['step']) < 0
        ? 'runbook_preconditions'
        : known
          ? event.SreKind
          : 'unknown';
    if (modeChange) {
      params['mode'] = this.transloco.translate(`support.remote.ai.mode.${assistMode}`);
      if (autonomousStopped) {
        params['reason'] = this.transloco.translate(`support.remote.ai.stopReason.${modeReason}`);
      }
    } else if (event.SreKind === 'state') {
      const next = text(data['to'] ?? data['state']);
      params['state'] = next ? this.transloco.translate(`support.remote.state.${next}`) : '';
    }
    return {
      seq: Number(event.SreSeq),
      icon: modeChange ? 'smart_toy' : (EVENT_ICONS[event.SreKind] ?? 'info'),
      tone: modeChange ? (autonomousStopped ? 'warn' : 'accent') : (EVENT_TONES[event.SreKind] ?? ''),
      key: `support.remote.event.${kind}`,
      params,
      text: ['note', 'summary', 'transferred', 'closed', 'ai_device_attached'].includes(
        event.SreKind,
      )
        ? text(event.SreText)
        : '',
      date: text(event.SreDateCreated),
    };
  }

  // ------------------------------------------------------------------ actions

  async createSession(launch: RemoteLaunch = {}) {
    if (!this.canWrite() || this.tabs().length >= this.maxTabs) return;
    const result = await this.ask<NewSessionResult>(SupportRemoteNewDialogComponent, { launch });
    if (!result || this.destroyed) return;
    const scoped = !!result.scopeKind && result.scopeKind !== 'devices';
    let response: unknown;
    try {
      response = await this.api.post<unknown>(
        `${this.context.base}/sessions`,
        {
          title: result.title,
          level: result.level,
          ...(!this.context.platform ? { customerUUID: result.customerUUID } : {}),
          ticketUUID: result.ticketUUID,
          deviceUUIDs: result.deviceUUIDs,
          ...(scoped
            ? {
                scopeKind: result.scopeKind,
                groupUUID: result.groupUUID ?? null,
                aiAutonomy: result.aiAutonomy,
                aiBudgetCredits: result.aiBudgetCredits ?? null,
                scopeMaxDevices: result.scopeMaxDevices ?? null,
              }
            : {}),
        },
        { silent: true },
      );
    } catch (error) {
      if (!this.destroyed) {
        this.snack.error(sessionCreateErrorText(error), 7000);
      }
      return;
    }
    const created = unwrap<
      RemoteRecord & { session?: RemoteRecord; skippedDeviceReasons?: unknown }
    >(response);
    const uuid = text(created?.session?.['SrsUUID'] ?? created?.['SrsUUID']);
    const skipped = skippedReasonKeys(created?.skippedDeviceReasons);
    if (skipped.length) {
      // Devices that could not join say why (outside the scope, other customer, limit...).
      this.snack.warning('support.remote.scope.skipped.title', 9000, {
        reasons: skipped.map((key) => this.transloco.translate(key)).join(' '),
      });
    } else {
      this.snack.success('support.remote.created');
    }
    await this.loadTabs(uuid);
    if (uuid) {
      this.select(uuid);
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { session: uuid },
        replaceUrl: true,
      });
    }
  }

  async sendNote() {
    const body = this.note().trim();
    if (!body || this.closed()) return;
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/notes`, { text: body });
    this.note.set('');
  }

  openDevice(uuid: string) {
    if (this.closed()) return;
    this.saveUi({ devices: { ...this.ui().devices, [this.selected()]: uuid } });
    this.activeDevice.set(uuid);
  }

  async addDevice() {
    const result = await this.prompt({
      title: 'support.remote.action.addDevice',
      confirm: 'support.remote.action.add',
      lookup: {
        label: 'support.remote.field.device',
        spec: this.lookups.device,
        exclude: this.devices().map((d) => text(d['NetworkDeviceNwdUUID'])),
      },
    });
    if (!result) return;
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/devices`, {
      deviceUUID: result.uuid,
    });
    await this.reloadDetail();
    if (this.devices().some((d) => text(d['NetworkDeviceNwdUUID']) === result.uuid)) {
      this.openDevice(result.uuid);
    }
  }

  /** "Atualizar escopo": a new snapshot, so devices created since then become eligible. */
  async refreshScope() {
    if (!this.canRefreshScope()) return;
    const result = await this.prompt({
      title: 'support.remote.scope.refresh',
      description: 'support.remote.scope.refreshHelp',
      confirm: 'support.remote.scope.refreshConfirm',
    });
    if (!result) return;
    try {
      await this.api.post(
        `${this.context.base}/sessions/${this.selected()}/scope/refresh`,
        {},
        { silent: true },
      );
      this.snack.success('support.remote.scope.refreshed');
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.scope.refreshFailed', 7000);
    }
    this.perimeterVersion.update((version) => version + 1);
    await this.reloadDetail();
  }

  async removeDevice(device: RemoteRecord, event: Event) {
    event.stopPropagation();
    const uuid = text(device['NetworkDeviceNwdUUID']);
    await this.api.delete(`${this.context.base}/sessions/${this.selected()}/devices/${uuid}`);
    if (this.activeDevice() === uuid) this.activeDevice.set('');
    await this.reloadDetail();
  }

  async addSupervisor() {
    const result = await this.prompt({
      title: 'support.remote.action.addSupervisor',
      description: 'support.remote.action.addSupervisorHelp',
      confirm: 'support.remote.action.add',
      lookup: {
        label: 'support.remote.field.user',
        spec: this.lookups.user,
        exclude: this.members().map((m) => text(m['SrmUserUUID'])),
      },
    });
    if (!result) return;
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/members`, {
      userUUID: result.uuid,
    });
    await this.reloadDetail();
  }

  async watch() {
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/watch`, {});
    await this.reloadDetail();
  }

  async transfer() {
    const result = await this.prompt({
      title: 'support.remote.action.transfer',
      description: 'support.remote.action.transferHelp',
      confirm: 'support.remote.action.transferConfirm',
      lookup: {
        label: 'support.remote.field.technician',
        spec: this.lookups.user,
        exclude: [text(this.session()?.['SrsTechnicianUUID'])],
      },
      text: { label: 'support.remote.field.transferNote', required: false, max: 4000 },
    });
    const session = this.session();
    if (!result || !session) return;
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/transfer`, {
      revision: Number(session['SrsRevision']),
      technicianUUID: result.uuid,
      ...(result.text ? { note: result.text } : {}),
    });
    this.snack.success('support.remote.transferred');
    await this.refreshTabsQuietly();
  }

  async toggleWaiting() {
    const session = this.session();
    if (!session) return;
    await this.api.put(`${this.context.base}/sessions/${this.selected()}`, {
      revision: Number(session['SrsRevision']),
      state: session['SrsState'] === 'waiting_customer' ? 'open' : 'waiting_customer',
    });
    await this.reloadDetail();
  }

  async changeLevel() {
    const session = this.session();
    if (!session || !this.isTechnician()) return;
    if (!this.canChangeLevel()) return;
    const levels = this.permittedLevels();
    const result = await this.ask<SupportRemoteLevelResult>(SupportRemoteLevelDialogComponent, {
      current: this.currentLevel(),
      levels,
    });
    if (!result || result.level === this.currentLevel()) return;
    try {
      const response = await this.api.put<unknown>(
        `${this.context.base}/sessions/${text(session['SrsUUID'])}/level`,
        levelChangePayload(result.level, result.reason),
        { silent: true },
      );
      const updated = unwrap<RemoteRecord & { session?: RemoteRecord }>(response);
      const next = updated?.session ?? updated;
      if (next && text(next['SrsUUID'])) {
        this.detail.update((detail) => (detail ? { ...detail, session: next } : detail));
      }
      await reconnectRemoteChannels(this.terminalChannels);
      this.snack.success('support.remote.levelChanged');
      await this.reloadDetail();
    } catch (error) {
      const code = text((error as { error?: { code?: unknown } })?.error?.code);
      this.snack.error(levelChangeErrorKey(code), 7000);
    }
  }

  async closeSession() {
    const session = this.session();
    if (!session) return;
    const result = await this.prompt({
      title: 'support.remote.action.close',
      description: 'support.remote.action.closeHelp',
      confirm: 'support.remote.action.closeConfirm',
      text: { label: 'support.remote.field.summary', required: true, max: 4000 },
      // Draft from the AI copilot; the technician reviews it before closing.
      aiSummary: this.canAssist()
        ? (language) => this.assist.summary(this.selected(), language)
        : undefined,
    });
    if (!result) return;
    await this.api.post(`${this.context.base}/sessions/${this.selected()}/close`, {
      revision: Number(session['SrsRevision']),
      summary: result.text,
      language: result.language,
    });
    this.snack.success('support.remote.closed');
    this.activeDevice.set('');
    await this.reloadDetail();
    await this.refreshTabsQuietly();
  }

  /** "Rodar runbook" on the open device terminal (or the copilot suggestion's device). */
  async runRunbook(request?: RunbookRequest) {
    // A suggestion without its device is refused: never fall back to the terminal that happens to be open.
    if (request && !request.deviceUUID) return;
    const deviceUUID = request ? request.deviceUUID : this.activeDevice();
    const device = this.devices().find((d) => text(d['NetworkDeviceNwdUUID']) === deviceUUID);
    if (!device || this.closed()) return;
    if (this.phone() && request) {
      this.openDevice(deviceUUID);
      this.setPhoneTab('terminal');
    }
    const result = await this.ask<boolean>(SupportRemoteRunDialogComponent, {
      sessionUUID: this.selected(),
      deviceUUID,
      deviceName: deviceName(device),
      vendorType: pick(device, 'NwdVendorType', 'NetworkDeviceVendorType'),
      osVersion: pick(device, 'NwdOsVersion', 'NetworkDeviceOsVersion'),
      canAutonomous: this.can('tenant.support.remote.runbooks.autonomous'),
      runbookUUID: request?.runbookUUID,
      params: request?.params,
    } satisfies RunRunbookData);
    if (result) {
      if (!this.phone() && !this.assistantOpen()) this.toggleAssistant();
      this.scheduleDetail(this.selected());
    }
  }

  /** "Gerar nova senha": rotation of the device password credential (needs session level N3). */
  async rotatePassword(provision = false) {
    const deviceUUID = this.activeDevice();
    const device = this.devices().find((d) => text(d['NetworkDeviceNwdUUID']) === deviceUUID);
    if (!device || this.closed() || (provision && !this.levelCredentialAvailable())) return;
    const result = await this.ask<boolean>(
      provision ? SupportRemoteProvisionDialogComponent : SupportRemoteRotateDialogComponent,
      {
        sessionUUID: this.selected(),
        deviceUUID,
        deviceName: deviceName(device),
        levelOk: sessionLevelAllowsRotation(this.session()),
      } satisfies RotateData,
    );
    if (result) {
      if (!this.phone() && !this.assistantOpen()) this.toggleAssistant();
      this.scheduleDetail(this.selected());
    }
  }

  private prompt(data: PromptData): Promise<PromptResult | undefined> {
    return this.ask<PromptResult>(SupportRemotePromptDialogComponent, data);
  }

  private async ask<R>(component: ComponentType<unknown>, data: unknown): Promise<R | undefined> {
    const binding = openCrudComponentDialog(this.dialog, component, 'crud-form-dialog', {
      data: { ...(data as object), context: this.context },
    });
    try {
      return await firstValueFrom(binding.ref.afterClosed() as Observable<R | undefined>);
    } finally {
      binding.stop();
    }
  }
}
