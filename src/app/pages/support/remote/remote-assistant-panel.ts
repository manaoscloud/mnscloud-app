import { ClipboardModule } from '@angular/cdk/clipboard';
import { pinchScale } from './remote-console-ux';
import { RemoteTextSizeComponent } from './remote-text-size';
import { REMOTE_CONTEXT } from './remote-context';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ComponentType } from '@angular/cdk/portal';
import { Observable, firstValueFrom } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleGroup, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { SnackbarService } from '../../../services/snackbar.service';
import { AuthService } from '../../../services/auth.service';
import { SlowConfirmDialogComponent } from '../../../shared/slow-confirm-dialog/slow-confirm-dialog';
import { MnsDateTimePipe } from '../../../shared/date-time/date-time.pipe';
import { openCrudComponentDialog } from '../../../shared/dialog/crud-dialog.util';
import {
  AssistMode,
  ChangeResult,
  RemoteAssistService,
  RemoteProposal,
  aiErrorKey,
  assistEntries,
  groupExecEntries,
  assistRequestErrorKey,
  assistThinking,
  canApprove,
  parseServerDate,
  canReject,
  changeResults,
  isProposalEvent,
  isAutonomousProposal,
  proposalChipClass,
  riskChipClass,
  safeChangeKey,
  sessionMode,
} from './remote-assistant';
import {
  ProposalDecisionData,
  ProposalDecisionResult,
  SupportRemoteProposalDecisionDialogComponent,
} from './remote-assistant-dialogs';
import {
  CredentialRotation,
  RemoteRunbookService,
  RunCard,
  RunbookRun,
  isRotationActive,
  isRunActive,
  RotationActive,
  canResolveRotation,
  rotationChipClass,
  rotationErrorKey,
  rotationStateKey,
  rotationModeKey,
  runCard,
  runChipClass,
  runbookMark,
  runbookRequestErrorKey,
  stepChipClass,
  stepStatusKey,
} from './remote-runbook';
import { RemoteEvent, RemoteRecord, text } from './remote-session';
import { aiAttachedCount, aiMeter, sessionScope } from './remote-scope';
import { BudgetData, SupportRemoteBudgetDialogComponent } from './remote-dialogs';
import { MnsComposerInputDirective } from '../../../shared/composer/composer-input.directive';
import {
  InlineSpan,
  MessageBlock,
  inlineSpans,
  messageBlocks,
} from '../../../shared/message-layout/message-layout';

/** What the "Rodar" shortcut of a copilot suggestion asks the console to open. */
export type RunbookRequest = {
  runbookUUID: string;
  params: Record<string, string>;
  deviceUUID: string;
};

/**
 * Assistant side panel of one support session (ST-F): the AI copilot chat, the change proposals the
 * technician approves or rejects, and the Manual/Copiloto switch. It reads the session timeline the
 * console already streams (no stream of its own); only the proposals list is fetched, again after
 * every proposal_* / change_* event. AI text is never rendered as HTML: replies keep their
 * paragraphs, lists, **bold** and `code` as template elements (shared message layout).
 */
@Component({
  selector: 'mns-support-remote-assistant',
  providers: [RemoteAssistService, RemoteRunbookService],
  standalone: true,
  host: { '[class.compact]': 'compact()', '[style.--assist-text-scale]': 'textScale()' },
  imports: [
    ClipboardModule,
    RemoteTextSizeComponent,
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatTooltipModule,
    MnsComposerInputDirective,
    MnsDateTimePipe,
    NgTemplateOutlet,
    RouterLink,
    TranslocoPipe,
  ],
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
        min-width: 0;
        height: 100%;
        overscroll-behavior: contain;
      }
      /* Only the chat scrolls: the head, the mode switch and the composer keep their size while the
         conversation grows (a flex column shrinks every child by default). */
      :host > :not(.scroll-wrap) {
        flex-shrink: 0;
      }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .head h2 {
        margin: 0;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 1.125rem;
        font-weight: 500;
      }
      .head h2 mat-icon {
        color: var(--mat-sys-color-primary);
        font-size: 20px;
        width: 20px;
        height: 20px;
      }
      /* Assistant modes: full-width segmented switch in the theme colors (Material 22 tokens). */
      mat-button-toggle-group.mode {
        --mat-button-toggle-shape: 20px;
        --mat-button-toggle-height: 38px;
        --mat-button-toggle-divider-color: var(
          --mat-sys-color-outline,
          var(--mat-sys-color-on-surface-variant)
        );
        --mat-button-toggle-text-color: var(--mat-sys-color-on-surface);
        --mat-button-toggle-background-color: transparent;
        --mat-button-toggle-selected-state-background-color: var(--mat-sys-color-primary-container);
        --mat-button-toggle-selected-state-text-color: var(--mat-sys-color-on-primary-container);
        --mat-button-toggle-label-text-weight: 500;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        width: 100%;
        border: 1px solid var(--mat-sys-color-outline, var(--mat-sys-color-on-surface-variant));
        border-radius: 20px;
        overflow: hidden;
      }
      mat-button-toggle-group.mode mat-button-toggle {
        width: 100%;
      }
      .start {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        padding: 24px 4px;
        text-align: center;
        color: var(--mat-sys-color-on-surface-variant);
      }
      .start-icon {
        width: 52px;
        height: 52px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .suggestions {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 100%;
      }
      .suggestion {
        text-align: left;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--mat-sys-color-outline-variant);
        background: var(--mat-sys-color-surface-container-low);
        color: var(--mat-sys-color-on-surface);
        font: inherit;
        cursor: pointer;
      }
      .suggestion:hover {
        background: var(--mat-sys-color-surface-container-highest);
      }
      .meta {
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.8125rem;
        overflow-wrap: anywhere;
      }
      .head-end {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .proposals {
        flex: 0 0 auto;
      }
      .proposals summary {
        cursor: pointer;
        font-size: 0.875rem;
        font-weight: 500;
      }
      .proposals-body {
        max-height: 38vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 6px;
      }
      /* The chat never shrinks below its content: only .scroll clips and scrolls it. */
      .chat {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      /* Own scroll layer with layout and paint containment: new stream events repaint only this
         box, and the browser never reuses a stale paint of the list (overlapping replies). */
      .scroll {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overflow-anchor: none;
        contain: content;
        isolation: isolate;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .scroll-wrap {
        position: relative;
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
      }
      .jump {
        position: absolute;
        right: 12px;
        bottom: 8px;
        z-index: 1;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      }
      @media (max-width: 1280px) {
        .focus-toggle {
          display: none;
        }
      }
      h3 {
        margin: 4px 0 0;
        font-size: 0.875rem;
      }
      .bubble {
        padding: 8px 12px;
        border-radius: 12px;
        max-width: 92%;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .bubble.user {
        align-self: flex-end;
        background: var(--mat-sys-color-primary-container);
        color: var(--mat-sys-color-on-primary-container);
      }
      .bubble.assistant {
        align-self: flex-start;
        background: var(--mat-sys-color-surface-container-highest);
        white-space: normal;
      }
      .bubble.assistant p,
      .bubble.assistant ol,
      .bubble.assistant ul {
        margin: 0 0 8px;
      }
      .bubble.assistant ol,
      .bubble.assistant ul {
        padding-left: 20px;
      }
      .bubble.assistant li + li {
        margin-top: 4px;
      }
      .bubble.assistant code {
        font-family: monospace;
        font-size: 0.8125rem;
        padding: 0 4px;
        border-radius: 4px;
        background: var(--mat-sys-color-surface-container-low);
      }
      .when {
        display: block;
        margin-top: 4px;
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.6875rem;
      }
      .notice-hint {
        display: block;
        margin-top: 4px;
      }
      .notice a {
        color: inherit;
        font-weight: 500;
      }
      .notice {
        display: flex;
        gap: 8px;
        align-items: flex-start;
        padding: 8px 12px;
        border-radius: 8px;
        font-size: 0.875rem;
        overflow-wrap: anywhere;
        color: var(--mat-sys-color-on-error-container);
        background: var(--mat-sys-color-error-container);
      }
      .thinking {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--mat-sys-color-on-surface-variant);
        font-size: 0.875rem;
      }
      .thinking .stop-ai {
        margin-left: auto;
      }
      .ai-meter {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.8125rem;
        color: var(--mat-sys-color-on-surface-variant);
      }
      .ai-meter .meter-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ai-meter .bar {
        height: 6px;
        border-radius: 3px;
        overflow: hidden;
        background: var(--mat-sys-color-surface-container-highest);
      }
      .ai-meter .bar span {
        display: block;
        height: 100%;
        background: var(--mat-sys-color-primary);
      }
      .ai-meter.exhausted .bar span {
        background: var(--mat-sys-color-error);
      }
      .ai-meter.exhausted .used {
        color: var(--mat-sys-color-error);
        font-weight: 500;
      }
      .card {
        border: 1px solid var(--mat-sys-color-outline-variant);
        border-radius: 10px;
        padding: 8px 10px;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      /* A <details> card is a block (a flex <details> can lose its content height in Chromium). */
      details.card {
        display: block;
      }
      details.card > * + * {
        margin-top: 6px;
      }
      .card summary {
        cursor: pointer;
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
      }
      .card-head {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        justify-content: space-between;
      }
      .card-head strong {
        overflow-wrap: anywhere;
      }
      .chips {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        align-items: center;
      }
      pre {
        margin: 0;
        padding: 6px 8px;
        border-radius: 6px;
        max-height: 200px;
        overflow: auto;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 0.75rem;
        background: var(--mat-sys-color-surface-container-highest);
      }
      .cmd {
        font-family: monospace;
        font-size: 0.75rem;
        overflow-wrap: anywhere;
      }
      .safe {
        display: flex;
        gap: 6px;
        align-items: flex-start;
        font-size: 0.8125rem;
        color: var(--mns-on-note-container);
        background: var(--mns-note-container);
        padding: 6px 8px;
        border-radius: 8px;
      }
      .safe mat-icon,
      .notice mat-icon {
        flex: none;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
      .result {
        font-size: 0.8125rem;
        overflow-wrap: anywhere;
      }
      .actions {
        display: flex;
        gap: 6px;
        justify-content: flex-end;
        flex-wrap: wrap;
      }
      ol.steps {
        margin: 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      ol.steps li {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
        font-size: 0.8125rem;
        overflow-wrap: anywhere;
      }
      ol.steps li.current {
        font-weight: 600;
      }
      .empty {
        color: var(--mat-sys-color-on-surface-variant);
        padding: 16px 8px;
        text-align: center;
        font-size: 0.875rem;
      }
      :host.compact .chat:has(> .start:only-child) {
        flex: 1;
      }
      :host.compact .start {
        flex: 1;
        justify-content: center;
      }
      .head[hidden] {
        display: none;
      }
      .scroll {
        touch-action: pan-y;
        overscroll-behavior: contain;
        font-size: calc(0.9375rem * var(--assist-text-scale, 100) / 100);
      }
      .scroll .meta,
      .scroll .notice,
      .scroll .thinking,
      .scroll .cmd,
      .scroll .safe,
      .scroll code,
      .scroll pre {
        font-size: 0.93em;
      }
      .scroll .when {
        font-size: 0.75em;
      }
      textarea[mnsComposerInput] {
        font-size: 16px;
        line-height: 24px;
        min-height: 48px;
        max-height: 138px;
      }
      :host.compact > :not(.scroll-wrap):not(.head) {
        margin-left: 16px;
        margin-right: 16px;
      }
      :host.compact .scroll {
        padding: 12px 16px;
      }
      :host.compact mat-button-toggle-group.mode {
        --mat-button-toggle-height: 36px;
        --mat-button-toggle-selected-state-background-color: color-mix(
          in srgb,
          var(--mat-sys-color-primary) 14%,
          transparent
        );
        --mat-button-toggle-selected-state-text-color: var(--mat-sys-color-on-surface);
        width: auto;
        box-sizing: border-box;
      }
      :host.compact > .meta {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 12px;
      }
      :host.compact .compact-suggestions {
        width: auto;
        flex-direction: row;
        overflow-x: auto;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
        overscroll-behavior: contain;
      }
      .compact-suggestions::-webkit-scrollbar {
        display: none;
      }
      .compact-suggestions .suggestion {
        flex: none;
        white-space: nowrap;
        scroll-snap-align: start;
        min-height: 48px;
      }
      :host.compact .mns-composer {
        margin-top: auto;
      }
      :host.compact .mns-composer-foot {
        display: none;
      }
    `,
  ],
  template: `
    <div class="head" [hidden]="compact()">
      <h2><mat-icon>auto_awesome</mat-icon>{{ 'support.remote.ai.title' | transloco }}</h2>
      <span class="head-end">
        <mns-remote-text-size [value]="textScale()" (valueChange)="textScaleChange.emit($event)" />
        @if (mode() === 'runbook' || !technician() || closed()) {
          <span class="status-pill status-chip chip-skipped">{{
            'support.remote.ai.mode.' + mode() | transloco
          }}</span>
        }
        <button
          mat-icon-button
          type="button"
          class="focus-toggle"
          (click)="focusToggled.emit()"
          [attr.aria-pressed]="focusMode()"
          [matTooltip]="
            (focusMode() ? 'support.remote.ai.focusOff' : 'support.remote.ai.focusOn') | transloco
          "
          [attr.aria-label]="
            (focusMode() ? 'support.remote.ai.focusOff' : 'support.remote.ai.focusOn') | transloco
          "
        >
          <mat-icon>{{ focusMode() ? 'close_fullscreen' : 'open_in_full' }}</mat-icon>
        </button>
        <button
          mat-icon-button
          type="button"
          (click)="closeRequested.emit()"
          [matTooltip]="'support.remote.ai.close' | transloco"
          [attr.aria-label]="'support.remote.ai.close' | transloco"
        >
          <mat-icon>close</mat-icon>
        </button>
      </span>
    </div>
    @if (technician() && !closed()) {
      <mat-button-toggle-group
        #modeGroup
        class="mode"
        [value]="mode()"
        [disabled]="modeBusy() || mode() === 'runbook'"
        (change)="changeMode($event.value)"
        [attr.aria-label]="'support.remote.ai.mode' | transloco"
        [matTooltip]="'support.remote.ai.modeHelp' | transloco"
      >
        <mat-button-toggle value="manual">{{
          'support.remote.ai.mode.manual' | transloco
        }}</mat-button-toggle>
        <mat-button-toggle value="copilot">{{
          'support.remote.ai.mode.copilot' | transloco
        }}</mat-button-toggle>
        <mat-button-toggle
          value="autonomous"
          [disabled]="!autonomyEnabled()"
          [attr.aria-disabled]="!autonomyEnabled()"
          [matTooltip]="
            (autonomyEnabled()
              ? 'support.remote.ai.modeAutonomousHelp'
              : 'support.remote.ai.autonomyDisabled') | transloco
          "
        >{{ 'support.remote.ai.mode.autonomous' | transloco }}</mat-button-toggle>
      </mat-button-toggle-group>
    }
    @if (!autonomyEnabled() && technician() && !closed()) {
      <div class="meta" role="status">{{ 'support.remote.ai.autonomyDisabled' | transloco }}</div>
    }
    <div class="meta">
      {{
        (mode() === 'autonomous'
          ? 'support.remote.ai.modeAutonomousHelp'
          : mode() === 'copilot'
          ? 'support.remote.ai.modeCopilotHelp'
          : mode() === 'runbook'
            ? 'support.remote.ai.modeRunbookHelp'
            : 'support.remote.ai.modeManualHelp'
        ) | transloco
      }}
    </div>
    @if (mode() === 'autonomous') {
      <div class="meta autonomous-counter" role="status">
        {{ 'support.remote.ai.autonomousCounter' | transloco: { count: autonomousChanges() } }}
      </div>
    }
    @if (mode() === 'autonomous' && canStop() && !closed()) {
      <div class="meta" role="note">
        {{ 'support.remote.ai.stopAutonomousHelp' | transloco }}
        <button
          mat-stroked-button
          type="button"
          class="stop-ai"
          [disabled]="stopping()"
          (click)="stop()"
        >
          <mat-icon>stop_circle</mat-icon>
          {{ 'support.remote.ai.stop' | transloco }}
        </button>
      </div>
    }
    @if (meterVisible()) {
      <div
        class="ai-meter"
        role="status"
        [class.exhausted]="meter().exhausted"
        [attr.aria-label]="'support.remote.scope.meter.title' | transloco"
      >
        <div class="meter-row">
          <span class="used">{{
            (meter().budget === null
              ? 'support.remote.scope.meter.usedOnly'
              : 'support.remote.scope.meter.used'
            ) | transloco: { used: meter().used, budget: meter().budget }
          }}</span>
          <span class="attached">{{
            'support.remote.scope.meter.attached' | transloco: { count: attachedCount() }
          }}</span>
        </div>
        @if (meter().budget !== null) {
          <div class="bar"><span [style.width.%]="meter().percent"></span></div>
        }
        @if (meter().exhausted) {
          <div class="meter-row">
            <span>{{ 'support.remote.scope.meter.exhausted' | transloco }}</span>
            @if (canRaiseBudget() && !closed()) {
              <button
                mat-stroked-button
                type="button"
                class="raise-budget"
                [disabled]="budgetBusy()"
                (click)="raiseBudget()"
              >
                <mat-icon>savings</mat-icon>
                {{ 'support.remote.scope.budget.raise' | transloco }}
              </button>
            }
          </div>
        }
      </div>
    }
    @if (proposals().length) {
      <details
        class="proposals"
        [open]="hasOpenProposals() || proposalsForced()"
        (toggle)="proposalsForced.set($any($event.target).open)"
      >
        <summary>
          {{ 'support.remote.proposal.title' | transloco }} ({{ proposals().length }})
        </summary>
        <div class="proposals-body">
          @for (proposal of proposals(); track proposal.SrpUUID) {
            <article class="card" [attr.aria-label]="proposal.SrpTitle">
              <div class="card-head">
                <strong data-report-mask>{{ proposal.SrpTitle }}</strong>
                <span class="chips">
                  <span
                    class="status-pill status-chip"
                    [class]="'status-pill status-chip ' + risk(proposal.SrpRisk)"
                    >{{ 'support.remote.proposal.risk.' + proposal.SrpRisk | transloco }}</span
                  >
                  <span
                    class="status-pill status-chip"
                    [class]="'status-pill status-chip ' + statusChip(proposal.SrpStatus)"
                    >{{ 'support.remote.proposal.status.' + proposal.SrpStatus | transloco }}</span
                  >
                </span>
              </div>
              <div class="meta">
                {{ proposal.DeviceName }}
                @if (isAutonomousProposal(proposal)) {
                  · <span class="status-pill status-chip chip-info">{{
                    'support.remote.proposal.autonomous' | transloco
                  }}</span>
                }
                @if (proposal.SrpStatus === 'proposed' && proposal.SrpExpiresAt) {
                  ·
                  {{
                    'support.remote.proposal.expires'
                      | transloco
                        : { date: (proposal.SrpExpiresAt | mnsDateTime: 'short' : 'short') }
                  }}
                }
              </div>
              @if (proposal.SrpJustification) {
                <div class="result" data-report-mask>{{ proposal.SrpJustification }}</div>
              }
              <details>
                <summary>
                  {{ 'support.remote.proposal.commands' | transloco }} ({{
                    proposal.SrpCommands.length
                  }})
                </summary>
                <button
                  mat-button
                  type="button"
                  [cdkCopyToClipboard]="proposal.SrpCommands.join('\\n')"
                >
                  <mat-icon>content_copy</mat-icon>{{ 'support.remote.copy' | transloco }}
                </button>
                <pre data-report-mask>{{ proposal.SrpCommands.join('\\n') }}</pre>
                <div class="meta">{{ 'support.remote.proposal.verify' | transloco }}</div>
                <button
                  mat-button
                  type="button"
                  [cdkCopyToClipboard]="proposal.SrpVerify.join('\\n')"
                >
                  <mat-icon>content_copy</mat-icon>{{ 'support.remote.copy' | transloco }}
                </button>
                <pre data-report-mask>{{ proposal.SrpVerify.join('\\n') }}</pre>
                @if (proposal.SrpRollback.length) {
                  <div class="meta">{{ 'support.remote.proposal.rollback' | transloco }}</div>
                  <button
                    mat-button
                    type="button"
                    [cdkCopyToClipboard]="proposal.SrpRollback.join('\\n')"
                  >
                    <mat-icon>content_copy</mat-icon>{{ 'support.remote.copy' | transloco }}
                  </button>
                  <pre data-report-mask>{{ proposal.SrpRollback.join('\\n') }}</pre>
                }
              </details>
              <div class="safe">
                <mat-icon>shield</mat-icon>
                <span>{{ safeKey(proposal.SrpSafeChange) | transloco }}</span>
              </div>
              @if (resultOf(proposal); as result) {
                <div class="result" role="status">
                  <strong>{{ 'support.remote.proposal.result' | transloco }}:</strong>
                  {{ 'support.remote.proposal.status.' + result.status | transloco }}
                  @if (result.rollbackMethod && result.rollbackMethod !== 'none') {
                    ·
                    {{
                      (result.rollbackFired || result.status === 'rolled_back'
                        ? 'support.remote.proposal.rollbackFired'
                        : 'support.remote.proposal.rollbackArmed'
                      ) | transloco
                    }}
                  }
                  @if (result.pendingReboot) {
                    · {{ 'support.remote.proposal.pendingReboot' | transloco }}
                  }
                  @if (result.errorCode || result.errorMessage) {
                    <br />
                    <span data-report-mask>{{ result.errorCode }} {{ result.errorMessage }}</span>
                  }
                </div>
              }
              @if (proposal.SrpDecisionNote) {
                <div class="meta" data-report-mask>{{ proposal.SrpDecisionNote }}</div>
              }
              @if (technician() && !closed() && !canConsole() && showApprove(proposal)) {
                <div class="meta">{{ 'support.remote.proposal.needsConsole' | transloco }}</div>
              }
              @if (technician() && !closed() && (showApprove(proposal) || canRejectIt(proposal))) {
                <div class="actions">
                  @if (canRejectIt(proposal)) {
                    <button
                      mat-stroked-button
                      type="button"
                      [disabled]="busyProposal() === proposal.SrpUUID"
                      (click)="decide(proposal, 'reject')"
                    >
                      {{ 'support.remote.proposal.reject' | transloco }}
                    </button>
                  }
                  @if (showApprove(proposal) && canConsole()) {
                    <button
                      mat-flat-button
                      type="button"
                      [disabled]="busyProposal() === proposal.SrpUUID"
                      (click)="decide(proposal, 'approve')"
                    >
                      {{
                        (proposal.SrpStatus === 'approved'
                          ? 'support.remote.proposal.retry'
                          : 'support.remote.proposal.approve'
                        ) | transloco
                      }}
                    </button>
                  }
                </div>
              }
            </article>
          }
        </div>
      </details>
    }
    @if (runCards().length) {
      <details class="proposals" [open]="hasActiveRun()">
        <summary>
          {{ 'support.remote.runbooks.card.title' | transloco }} ({{ runCards().length }})
        </summary>
        <div class="proposals-body">
          @for (card of runCards(); track card.run.SrxUUID) {
            <article class="card" [attr.aria-label]="card.run.RunbookName">
              <div class="card-head">
                <strong data-report-mask>{{ card.run.RunbookName }}</strong>
                <span class="chips">
                  <span class="status-pill status-chip chip-skipped">{{
                    'support.remote.runbooks.mode.' + card.run.SrxMode | transloco
                  }}</span>
                  <span
                    class="status-pill status-chip"
                    [class]="'status-pill status-chip ' + runChip(card.run.SrxStatus)"
                    >{{
                      'support.remote.runbooks.run.status.' + card.run.SrxStatus | transloco
                    }}</span
                  >
                </span>
              </div>
              <div class="meta">
                {{ card.run.DeviceName }}
                @if (card.currentNumber) {
                  ·
                  {{
                    'support.remote.runbooks.card.current'
                      | transloco: { current: card.currentNumber, total: card.total }
                  }}
                } @else if (card.run.SrxStep === -1 && card.active) {
                  · {{ 'support.remote.runbooks.card.preconditions' | transloco }}
                }
              </div>
              @if (card.preconditions; as pre) {
                <div class="result">
                  {{ 'support.remote.runbooks.card.preconditions' | transloco }}:
                  {{ stepKey(pre.status) | transloco }}
                </div>
              }
              <ol class="steps">
                @for (step of card.steps; track step.index) {
                  <li [class.current]="step.current">
                    <span
                      class="status-pill status-chip"
                      [class]="'status-pill status-chip ' + stepChip(step.status)"
                      >{{ stepKey(step.status) | transloco }}</span
                    >
                    <span data-report-mask>{{
                      step.title ||
                        ('support.remote.runbooks.card.stepN'
                          | transloco: { number: step.index + 1 })
                    }}</span>
                    @if (step.proposalUUID) {
                      <button
                        mat-button
                        type="button"
                        (click)="proposalsForced.set(!proposalsForced())"
                      >
                        {{ 'support.remote.runbooks.card.viewProposal' | transloco }}
                      </button>
                    }
                  </li>
                }
              </ol>
              @if (card.errorKey) {
                <div class="result" role="status">{{ card.errorKey | transloco }}</div>
              }
              @if (technician() && !closed() && card.active) {
                <div class="actions">
                  <button
                    mat-stroked-button
                    type="button"
                    [disabled]="busyRun() === card.run.SrxUUID"
                    (click)="cancelRun(card.run)"
                  >
                    {{ 'support.remote.runbooks.card.cancel' | transloco }}
                  </button>
                </div>
              }
            </article>
          }
        </div>
      </details>
    }
    @if (rotations().length) {
      <details class="proposals" [open]="hasActiveRotation()">
        <summary>
          {{ 'support.remote.runbooks.rotation.title' | transloco }} ({{ rotations().length }})
        </summary>
        <div class="proposals-body">
          @for (rotation of rotations(); track rotation.ScrUUID) {
            <article class="card">
              <div class="card-head">
                <strong data-report-mask>{{ rotation.DeviceName }}</strong>
                <span>{{ rotationMode(rotation) | transloco }}</span>
                <span
                  class="status-pill status-chip"
                  [class]="'status-pill status-chip ' + rotationChip(rotation.ScrState)"
                  >{{
                    'support.remote.runbooks.rotation.state.' + rotation.ScrState | transloco
                  }}</span
                >
              </div>
              @if (rotation.CredentialUsername) {
                <div class="meta" data-report-mask>{{ rotation.CredentialUsername }}</div>
              }
              <div class="result" role="status">{{ rotationHelp(rotation) | transloco }}</div>
              @if (technician() && !closed() && canConsole() && canResolve(rotation)) {
                <div class="result" role="alert">
                  {{ 'support.remote.runbooks.rotation.resolve.explain' | transloco }}
                </div>
                <div class="actions">
                  <button
                    mat-stroked-button
                    type="button"
                    [disabled]="busyRotation() === rotation.ScrUUID"
                    (click)="resolveRotation(rotation, 'current')"
                  >
                    {{ 'support.remote.runbooks.rotation.resolve.current' | transloco }}
                  </button>
                  <button
                    mat-flat-button
                    type="button"
                    [disabled]="busyRotation() === rotation.ScrUUID"
                    (click)="resolveRotation(rotation, 'new')"
                  >
                    {{ 'support.remote.runbooks.rotation.resolve.new' | transloco }}
                  </button>
                </div>
              }
              @if (rotation.ScrErrorCode) {
                <div class="meta">{{ rotationError(rotation.ScrErrorCode) | transloco }}</div>
              }
            </article>
          }
        </div>
      </details>
    }
    <div class="scroll-wrap">
      <div
        class="scroll"
        #scroll
        (scroll)="onScroll()"
        (pointerdown)="pinchStart($event)"
        (pointermove)="pinchMove($event)"
        (pointerup)="pinchEnd($event)"
        (pointercancel)="pinchEnd($event)"
        (lostpointercapture)="pinchEnd($event)"
        (gesturestart)="gestureStart($event)"
        (gesturechange)="gestureChange($event)"
      >
        <div class="chat" aria-live="polite">
          @if (!entries().length && !thinking()) {
            <div class="start">
              <span class="start-icon"><mat-icon>smart_toy</mat-icon></span>
              <span>{{
                (canAssist() ? 'support.remote.ai.empty' : 'support.remote.ai.emptyReadOnly')
                  | transloco
              }}</span>
              @if (!compact() && canAssist() && !closed()) {
                <div class="suggestions">
                  @for (key of suggestions; track key) {
                    <button type="button" class="suggestion" (click)="suggest(key)">
                      {{ key | transloco }}
                    </button>
                  }
                </div>
              }
            </div>
          }
          @for (entry of chatItems(); track entry.seq) {
            @if (entry.type === 'execs') {
              <details class="card">
                <summary>
                  <mat-icon>terminal</mat-icon>
                  <strong>{{
                    'support.remote.ai.exec.group' | transloco: { count: entry.items.length }
                  }}</strong>
                  @for (count of entry.counts; track count.status) {
                    <span
                      class="status-pill status-chip"
                      [class]="'status-pill status-chip ' + execChip(count.status)"
                      >{{ count.total }} · {{ execStatusKey(count.status) | transloco }}</span
                    >
                  }
                </summary>
                @for (item of entry.items; track item.seq) {
                  <ng-container
                    *ngTemplateOutlet="execCard; context: { $implicit: item }"
                  ></ng-container>
                }
              </details>
            } @else if (entry.type === 'request') {
              <div class="bubble user" data-report-mask>
                {{ entry.text }}
                <span class="when">{{ entry.date | mnsDateTime: 'short' : 'short' }}</span>
              </div>
            } @else if (entry.type === 'reply') {
              <div class="bubble assistant" data-report-mask>
                @for (block of replyBlocks(entry.text); track $index) {
                  @if (block.kind === 'paragraph') {
                    <p>
                      @for (line of block.lines; track $index) {
                        @if (!$first) {
                          <br />
                        }
                        <ng-container
                          *ngTemplateOutlet="inline; context: { $implicit: line }"
                        ></ng-container>
                      }
                    </p>
                  } @else if (block.kind === 'ordered') {
                    <ol>
                      @for (item of block.items; track $index) {
                        <li>
                          <ng-container
                            *ngTemplateOutlet="inline; context: { $implicit: item }"
                          ></ng-container>
                        </li>
                      }
                    </ol>
                  } @else {
                    <ul>
                      @for (item of block.items; track $index) {
                        <li>
                          <ng-container
                            *ngTemplateOutlet="inline; context: { $implicit: item }"
                          ></ng-container>
                        </li>
                      }
                    </ul>
                  }
                }
                <span class="when">{{ entry.date | mnsDateTime: 'short' : 'short' }}</span>
              </div>
            } @else if (entry.type === 'error') {
              <div class="notice" role="alert">
                <mat-icon>error</mat-icon>
                <span>
                  {{ errorKey(entry.code) | transloco }}
                  {{ 'support.remote.ai.manualStillAvailable' | transloco }}
                  @if (entry.code === 'AI_NOT_CONFIGURED') {
                    <span class="notice-hint">
                      @if (canManageAi()) {
                        {{ 'support.remote.ai.notConfigured.master' | transloco }}
                        <a routerLink="/settings/ai/features">{{
                          'support.remote.ai.notConfigured.open' | transloco
                        }}</a>
                      } @else {
                        {{ 'support.remote.ai.notConfigured.tenant' | transloco }}
                      }
                    </span>
                  }
                </span>
              </div>
            } @else if (entry.type === 'suggest') {
              <div class="card">
                <div class="card-head">
                  <strong
                    ><mat-icon>checklist</mat-icon>
                    {{ 'support.remote.runbooks.suggest.title' | transloco }}</strong
                  >
                </div>
                <div data-report-mask>{{ entry.name }} · {{ entry.device }}</div>
                @for (param of paramList(entry.params); track param[0]) {
                  <div class="cmd" data-report-mask>{{ param[0] }} = {{ param[1] }}</div>
                }
                <div class="meta">{{ 'support.remote.runbooks.suggest.help' | transloco }}</div>
                @if (technician() && !closed() && canRun() && entry.deviceUUID) {
                  <div class="actions">
                    <button
                      mat-flat-button
                      type="button"
                      (click)="
                        runbookRequested.emit({
                          runbookUUID: entry.runbookUUID,
                          params: entry.params,
                          deviceUUID: entry.deviceUUID,
                        })
                      "
                    >
                      {{ 'support.remote.runbooks.suggest.run' | transloco }}
                    </button>
                  </div>
                }
              </div>
            } @else if (entry.type === 'exec') {
              <ng-container
                *ngTemplateOutlet="execCard; context: { $implicit: entry }"
              ></ng-container>
            }
          }
          @if (thinking()) {
            <div class="thinking" role="status">
              <mat-icon>hourglass_top</mat-icon>
              {{ 'support.remote.ai.thinking' | transloco }}
              @if (mode() !== 'autonomous' && canStop() && !closed()) {
                <button
                  mat-stroked-button
                  type="button"
                  class="stop-ai"
                  [disabled]="stopping()"
                  (click)="stop()"
                >
                  <mat-icon>stop_circle</mat-icon>
                  {{ 'support.remote.ai.stop' | transloco }}
                </button>
              }
            </div>
          }
        </div>
      </div>
      @if (showJump()) {
        <button mat-flat-button type="button" class="jump" (click)="scrollToEnd()">
          <mat-icon>arrow_downward</mat-icon>
          {{ 'support.remote.ai.newReply' | transloco }}
        </button>
      }
    </div>
    @if (canAssist() && !closed()) {
      @if (compact()) {
        <div class="suggestions compact-suggestions">
          @for (key of suggestions; track key) {
            <button type="button" class="suggestion" (click)="suggest(key)">
              {{ key | transloco }}
            </button>
          }
        </div>
      }
      <div class="mns-composer">
        <label class="mns-composer-label" [for]="'remote-ai-' + sessionUUID()">{{
          'support.remote.ai.question' | transloco
        }}</label>
        <div class="mns-composer-box">
          <div class="mns-composer-row">
            <textarea
              #question
              mnsComposerInput
              [id]="'remote-ai-' + sessionUUID()"
              maxlength="4000"
              [placeholder]="'support.remote.ai.questionPlaceholder' | transloco"
              [ngModel]="message()"
              (ngModelChange)="message.set($event)"
              (composerSend)="send()"
            ></textarea>
            <button
              class="mns-composer-send"
              type="button"
              [disabled]="!message().trim() || sending()"
              (click)="send()"
              [attr.aria-label]="'support.remote.ai.send' | transloco"
              [matTooltip]="'support.remote.ai.send' | transloco"
            >
              <mat-icon [class.is-sending]="sending()">{{ sending() ? 'sync' : 'send' }}</mat-icon>
            </button>
          </div>
        </div>
        <div class="mns-composer-foot">
          <span>{{ 'composer.hint' | transloco }}</span>
          @if (message().length >= 3200) {
            <span class="mns-composer-count">{{ message().length }} / 4000</span>
          }
        </div>
      </div>
    } @else if (!closed()) {
      <div class="meta">{{ 'support.remote.ai.readOnly' | transloco }}</div>
    }
    <ng-template #execCard let-entry>
      <details class="card">
        <summary>
          <mat-icon>terminal</mat-icon>
          <strong>{{ entry.device }}</strong>
          <span
            class="status-pill status-chip"
            [class]="'status-pill status-chip ' + execChip(entry.status)"
            >{{ execStatusKey(entry.status) | transloco }}</span
          >
          <span class="meta">
            {{ 'support.remote.ai.exec.commands' | transloco: { count: entry.commands.length } }}
          </span>
        </summary>
        @for (command of entry.commands; track $index) {
          <div class="cmd" data-report-mask>
            $ {{ command.command }}
            <button
              mat-icon-button
              type="button"
              [cdkCopyToClipboard]="command.command"
              [attr.aria-label]="'support.remote.copy' | transloco"
            >
              <mat-icon>content_copy</mat-icon>
            </button>
            <span class="meta"
              >[{{ command.class }}
              @if (command.exitCode !== null) {
                · {{ 'support.remote.ai.exec.exit' | transloco: { code: command.exitCode } }}
              }
              @if (command.verdict === 'blocked') {
                · {{ 'support.remote.ai.exec.blocked' | transloco }}
              }
              ]</span
            >
          </div>
          @if (command.hidden) {
            <div class="meta">{{ 'support.remote.ai.exec.hidden' | transloco }}</div>
          } @else if (command.output) {
            <button mat-button type="button" [cdkCopyToClipboard]="command.output">
              <mat-icon>content_copy</mat-icon>{{ 'support.remote.copy' | transloco }}
            </button>
            <pre data-report-mask>{{ command.output }}</pre>
          }
          @if (command.truncated) {
            <div class="meta">{{ 'support.remote.ai.exec.truncated' | transloco }}</div>
          }
        }
        @if (entry.omitted) {
          <div class="meta">
            {{ 'support.remote.ai.exec.omitted' | transloco: { count: entry.omitted } }}
          </div>
        }
        @if (entry.error) {
          <div class="meta" data-report-mask>{{ entry.error }}</div>
        }
      </details>
    </ng-template>
    <ng-template #inline let-line>
      @for (span of spans(line); track $index) {
        @if (span.kind === 'strong') {
          <strong>{{ span.text }}</strong>
        } @else if (span.kind === 'code') {
          <code>{{ span.text }}</code>
        } @else {
          {{ span.text }}
        }
      }
    </ng-template>
  `,
})
export class SupportRemoteAssistantComponent {
  readonly compact = input(false);
  readonly textScale = input(100);
  readonly textScaleChange = output<number>();
  private readonly touches = new Map<number, { x: number; y: number }>();
  private pinchDistance = 0;
  private pinchInitialScale = 100;
  private distance() {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  pinchStart(event: PointerEvent) {
    if (event.pointerType !== 'touch' || this.touches.size >= 2) return;
    this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.touches.size === 2) {
      for (const id of this.touches.keys())
        (event.currentTarget as HTMLElement).setPointerCapture(id);
      this.pinchDistance = this.distance();
      this.pinchInitialScale = this.textScale();
    }
  }
  pinchMove(event: PointerEvent) {
    if (!this.touches.has(event.pointerId)) return;
    this.touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.touches.size !== 2) return;
    event.preventDefault();
    const scale = pinchScale(this.pinchInitialScale, this.pinchDistance, this.distance());
    if (scale !== this.textScale()) this.textScaleChange.emit(scale);
  }
  pinchEnd(event: PointerEvent) {
    this.touches.delete(event.pointerId);
  }
  /** iOS Safari zooms the page on its own gesture events even with touch-action: scale the text instead. */
  private gestureInitialScale = 100;
  gestureStart(event: Event) {
    event.preventDefault();
    this.gestureInitialScale = this.textScale();
  }
  gestureChange(event: Event) {
    event.preventDefault();
    const ratio = Number((event as Event & { scale?: number }).scale);
    if (!Number.isFinite(ratio) || this.touches.size === 2) return;
    const scale = pinchScale(this.gestureInitialScale, 1, ratio);
    if (scale !== this.textScale()) this.textScaleChange.emit(scale);
  }
  readonly context = inject(REMOTE_CONTEXT);
  readonly sessionUUID = input.required<string>();
  readonly session = input<RemoteRecord | null>(null);
  readonly events = input<readonly RemoteEvent[]>([]);
  /** The session technician with the write permission (mode and proposals). */
  readonly technician = input(false);
  /** Devices of the session (count of the ones the AI attached). */
  readonly devices = input<readonly RemoteRecord[]>([]);
  /** "Parar IA": the technician or a supervisor of the session. */
  readonly canStop = input(false);
  /** Effective support level already established by the console for the active equipment. */
  readonly effectiveLevel = input<string | null>(null);
  /** "Ampliar orçamento": technician or supervisor with the scope permission. */
  readonly canRaiseBudget = input(false);
  /** The technician who also holds `tenant.support.remote.assist` (chat). */
  readonly canAssist = input(false);
  readonly closed = input(false);
  /** Holds tenant.network.devices.console, required by the API to approve a change. */
  readonly canConsole = input(false);
  /** Holds runbooks.run and the device console permission: the copilot suggestion can be started. */
  readonly canRun = input(false);
  /** The session record changed (mode): the console reads it again. */
  readonly sessionChanged = output<void>();
  /** The user closed the panel (bottom sheet on narrow screens). */
  readonly closeRequested = output<void>();
  /** The assistant takes the wide column and the terminal a compact one (wide screens). */
  readonly focusMode = input(false);
  readonly focusToggled = output<void>();
  /** "Rodar" on a copilot runbook suggestion: the console opens the run dialog. */
  readonly runbookRequested = output<RunbookRequest>();

  private readonly service = inject(RemoteAssistService);
  private readonly runbooks = inject(RemoteRunbookService);
  private readonly snack = inject(SnackbarService);
  private readonly auth = inject(AuthService);
  /** Who can bind the copilot feature to a provider (Settings › AI › Features, platform scope). */
  readonly canManageAi = computed(() => {
    const permissions = this.auth.user()?.permissions ?? [];
    return (
      permissions.includes('platform.ai.manage') || permissions.includes('platform.master.access')
    );
  });
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  readonly message = signal('');
  readonly autonomyEnabled = signal(true);

  /** Paragraphs and lists of an AI reply (cached per text: change detection runs often). */
  private readonly blockCache = new Map<string, MessageBlock[]>();
  replyBlocks(value: string): MessageBlock[] {
    let blocks = this.blockCache.get(value);
    if (!blocks) {
      blocks = messageBlocks(value);
      if (this.blockCache.size > 200) this.blockCache.clear();
      this.blockCache.set(value, blocks);
    }
    return blocks;
  }

  /** Plain, bold and code runs of one reply line (rendered as elements, never as HTML). */
  spans(line: string): InlineSpan[] {
    return inlineSpans(line);
  }
  readonly sending = signal(false);
  readonly modeBusy = signal(false);
  readonly busyProposal = signal('');
  readonly proposals = signal<RemoteProposal[]>([]);
  readonly runs = signal<RunbookRun[]>([]);
  readonly rotations = signal<CredentialRotation[]>([]);
  readonly busyRun = signal('');
  readonly proposalsForced = signal(false);
  private readonly now = signal(Date.now());
  private readonly modeGroup = viewChild<MatButtonToggleGroup>('modeGroup');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroll');
  private nearBottom = true;
  private lastDecision = { uuid: '', at: 0 };

  readonly mode = computed<AssistMode | 'runbook'>(() => sessionMode(this.session()));
  readonly autonomousChanges = computed(() => {
    const value = Number(this.session()?.['SrsAutoChanges']);
    return Number.isFinite(value) && value >= 0 ? Math.min(10, Math.floor(value)) : 0;
  });
  readonly entries = computed(() => assistEntries(this.events()));
  /** Chat rows: consecutive device queries of the assistant collapse into one group. */
  readonly chatItems = computed(() => groupExecEntries(this.entries()));
  /** "Nova resposta": something arrived while the technician reads further up. */
  readonly showJump = signal(false);
  readonly thinking = computed(() => assistThinking(this.session(), this.events()));
  readonly meter = computed(() => aiMeter(this.session(), this.events()));
  readonly attachedCount = computed(() => aiAttachedCount(this.devices()));
  /** The meter shows on scoped sessions and on any session that has a credit budget. */
  readonly meterVisible = computed(
    () => sessionScope(this.session()).scoped || this.meter().budget !== null,
  );
  readonly stopping = signal(false);
  readonly budgetBusy = signal(false);
  readonly hasOpenProposals = computed(() =>
    this.proposals().some((p) => ['proposed', 'approved', 'applying'].includes(p.SrpStatus)),
  );
  readonly results = computed(() => changeResults(this.events()));
  readonly runCards = computed<RunCard[]>(() =>
    this.runs().map((run) => runCard(run, this.events())),
  );
  readonly hasActiveRun = computed(() => this.runs().some((run) => isRunActive(run)));
  readonly hasActiveRotation = computed(() => this.rotations().some((r) => isRotationActive(r)));
  /** Changes when a runbook, rotation, proposal or change event arrives: reloads runs and rotations. */
  private readonly runbookEventKey = computed(
    () => `${runbookMark(this.events())}:${this.proposalMark()}`,
  ); /** Highest proposal_* / change_* sequence: a change reloads the proposal list. */
  private readonly proposalMark = computed(() =>
    this.events().reduce(
      (max, event) => (isProposalEvent(event.SreKind) ? Math.max(max, Number(event.SreSeq)) : max),
      0,
    ),
  );

  readonly risk = riskChipClass;
  readonly statusChip = proposalChipClass;
  /** Template-safe alias for the autonomous proposal badge predicate. */
  readonly isAutonomousProposal = isAutonomousProposal;
  readonly autonomousProposal = isAutonomousProposal;
  readonly safeKey = safeChangeKey;
  readonly errorKey = aiErrorKey;
  readonly runChip = runChipClass;
  readonly stepChip = stepChipClass;
  readonly stepKey = stepStatusKey;
  readonly rotationChip = rotationChipClass;
  readonly rotationHelp = rotationStateKey;
  readonly rotationMode = rotationModeKey;
  readonly canResolve = canResolveRotation;
  readonly busyRotation = signal('');
  readonly rotationError = rotationErrorKey;

  private destroyed = false;
  private loadTicket = 0;
  private runbookTicket = 0;

  constructor() {
    void this.service
      .settings()
      .then((settings) => this.autonomyEnabled.set(settings.autonomyEnabled))
      .catch(() => undefined);
    const timer = setInterval(() => this.now.set(Date.now()), 30000);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearInterval(timer);
    });
    effect(() => {
      const uuid = this.sessionUUID();
      // A different session: nothing of the previous one (proposals, draft) stays on screen.
      untracked(() => {
        this.proposals.set([]);
        this.runs.set([]);
        this.rotations.set([]);
        this.proposalsForced.set(false);
        this.message.set('');
        this.nearBottom = true;
      });
      void uuid;
    });
    effect(() => {
      const uuid = this.sessionUUID();
      this.proposalMark();
      untracked(() => void this.loadProposals(uuid));
    });
    effect(() => {
      const uuid = this.sessionUUID();
      this.runbookEventKey();
      untracked(() => void this.loadRunbookState(uuid));
    });
    // Follow the newest entry or the "thinking" indicator while the user is near the bottom; scroll
    // after the browser laid the new rows out (next frame), never in the middle of a render.
    effect(() => {
      this.entries();
      this.thinking();
      untracked(() =>
        requestAnimationFrame(() => {
          if (this.destroyed) return;
          const el = this.scroller()?.nativeElement;
          if (!el) return;
          if (this.nearBottom) el.scrollTop = el.scrollHeight;
          else this.showJump.set(true);
        }),
      );
    });
  }

  canApproveIt = canApprove;

  /**
   * Approve (or retry an approved one): not while a decision is under 30 s old, and not when the
   * latest change_* of the proposal already finished without failing.
   */
  showApprove(proposal: RemoteProposal): boolean {
    if (!canApprove(proposal)) return false;
    if (proposal.SrpStatus === 'proposed') return true;
    const decided = parseServerDate(proposal.SrpDecidedAt);
    const recent = this.lastDecision.uuid === proposal.SrpUUID ? this.lastDecision.at : decided;
    if (Number.isFinite(recent) && this.now() - recent < 30000) return false;
    const result = this.results().get(proposal.SrpUUID);
    return !result || result.status === 'failed' || result.status === 'blocked';
  }

  onScroll() {
    const el = this.scroller()?.nativeElement;
    if (el) this.nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (this.nearBottom) this.showJump.set(false);
  }

  scrollToEnd() {
    const el = this.scroller()?.nativeElement;
    this.nearBottom = true;
    this.showJump.set(false);
    if (el) el.scrollTop = el.scrollHeight;
  }
  canRejectIt = canReject;

  resultOf(proposal: RemoteProposal): ChangeResult | undefined {
    if (['proposed', 'rejected', 'expired'].includes(text(proposal.SrpStatus))) return undefined;
    return this.results().get(proposal.SrpUUID);
  }

  execChip(status: string): string {
    return status === 'ok'
      ? 'chip-success'
      : status === 'blocked' || status === 'timeout'
        ? 'chip-warning'
        : 'chip-danger';
  }

  execStatusKey(status: string): string {
    return ['ok', 'blocked', 'failed', 'timeout'].includes(status)
      ? `support.remote.ai.exec.status.${status}`
      : 'support.remote.ai.exec.status.failed';
  }

  private async loadProposals(uuid: string) {
    const ticket = ++this.loadTicket;
    if (!uuid) {
      this.proposals.set([]);
      return;
    }
    try {
      const items = await this.service.proposals(uuid);
      if (this.destroyed || ticket !== this.loadTicket) return;
      // Open proposals first, then the most recent.
      const open = (p: RemoteProposal) =>
        ['proposed', 'approved', 'applying'].includes(p.SrpStatus) ? 0 : 1;
      this.proposals.set(
        [...items].sort(
          (a, b) =>
            open(a) - open(b) || text(b['SrpDateCreated']).localeCompare(text(a['SrpDateCreated'])),
        ),
      );
    } catch {
      // keep the last list; the next proposal event reads it again
    }
  }

  paramList(params: Record<string, string>): [string, string][] {
    return Object.entries(params);
  }

  private async loadRunbookState(uuid: string) {
    if (!uuid) return;
    const ticket = ++this.runbookTicket;
    try {
      const [runs, rotations] = await Promise.all([
        this.runbooks.runs(uuid).catch(() => null),
        this.runbooks.rotations(uuid).catch(() => null),
      ]);
      if (this.destroyed || ticket !== this.runbookTicket || uuid !== this.sessionUUID()) return;
      // Active first, then the most recent (the API already lists newest first).
      if (runs) {
        this.runs.set([...runs].sort((a, b) => Number(isRunActive(b)) - Number(isRunActive(a))));
      }
      if (rotations) {
        this.rotations.set(
          [...rotations].sort((a, b) => Number(isRotationActive(b)) - Number(isRotationActive(a))),
        );
      }
    } catch {
      // keep the last cards; the next runbook event reads them again
    }
  }

  /** Asks first (the answer decides which password the platform trusts), then sends it. */
  async resolveRotation(rotation: CredentialRotation, active: RotationActive) {
    if (this.busyRotation()) return;
    const ref = this.dialog.open(SlowConfirmDialogComponent, {
      width: '440px',
      panelClass: 'slow-confirm-dialog',
      disableClose: true,
      data: {
        title: this.transloco.translate(`support.remote.runbooks.rotation.resolve.${active}`),
        message: this.transloco.translate(
          `support.remote.runbooks.rotation.resolve.${active}Confirm`,
        ),
        confirmLabel: this.transloco.translate('Confirm'),
      },
    });
    if (!(await firstValueFrom(ref.afterClosed())) || this.destroyed) return;
    this.busyRotation.set(rotation.ScrUUID);
    try {
      await this.runbooks.resolveRotation(this.sessionUUID(), rotation, active);
      this.snack.success('support.remote.runbooks.rotation.resolve.done');
    } catch (error) {
      this.snack.error(
        runbookRequestErrorKey(error) || 'support.remote.runbooks.rotation.resolve.failed',
        8000,
      );
    } finally {
      this.busyRotation.set('');
      await this.loadRunbookState(this.sessionUUID());
    }
  }

  async cancelRun(run: RunbookRun) {
    if (this.busyRun()) return;
    this.busyRun.set(run.SrxUUID);
    try {
      await this.runbooks.cancelRun(this.sessionUUID(), run);
      this.snack.success('support.remote.runbooks.card.cancelled');
    } catch (error) {
      this.snack.error(
        runbookRequestErrorKey(error) || 'support.remote.runbooks.card.cancelFailed',
        7000,
      );
    } finally {
      this.busyRun.set('');
      await this.loadRunbookState(this.sessionUUID());
    }
  }

  /** Starter questions of the empty chat; a click fills the composer for review, never sends. */
  readonly suggestions = [
    'support.remote.ai.suggest.interfaces',
    'support.remote.ai.suggest.routes',
    'support.remote.ai.suggest.logs',
  ];
  private readonly question = viewChild<ElementRef<HTMLTextAreaElement>>('question');

  suggest(key: string) {
    this.message.set(this.transloco.translate(key));
    this.question()?.nativeElement.focus();
  }

  async send() {
    const body = this.message().trim();
    if (!body || this.sending() || this.closed()) return;
    this.sending.set(true);
    try {
      await this.service.send(this.sessionUUID(), body);
      this.message.set('');
      this.nearBottom = true;
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.ai.sendFailed', 6000);
    } finally {
      this.sending.set(false);
    }
  }

  /** Stops the AI run (`POST .../assist/stop`); the ai_stopped event ends "thinking". */
  async stop() {
    if (this.stopping() || !this.canStop()) return;
    this.stopping.set(true);
    try {
      await this.service.stop(this.sessionUUID());
      this.snack.success('support.remote.ai.stopped');
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.ai.stopFailed', 6000);
    } finally {
      this.stopping.set(false);
      this.sessionChanged.emit();
    }
  }

  /** "Ampliar orçamento" once the session budget is used up (only upward). */
  async raiseBudget() {
    const session = this.session();
    const meter = this.meter();
    if (!session || meter.budget === null || this.budgetBusy() || !this.canRaiseBudget()) return;
    const value = await this.ask<number>(SupportRemoteBudgetDialogComponent, {
      used: meter.used,
      budget: meter.budget,
    } satisfies BudgetData);
    if (!value || this.destroyed) return;
    this.budgetBusy.set(true);
    try {
      await this.service.raiseBudget(this.sessionUUID(), value, Number(session['SrsRevision']));
      this.snack.success('support.remote.scope.budget.raised');
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.scope.budget.failed', 6000);
    } finally {
      this.budgetBusy.set(false);
      this.sessionChanged.emit();
    }
  }

  async changeMode(value: AssistMode) {
    const session = this.session();
    if (!session || value === this.mode() || this.modeBusy()) return;
    if (value === 'autonomous' && !this.autonomyEnabled()) return;
    if (value === 'autonomous') {
      const levelKey = `support.remote.level.${this.effectiveLevel() || text(session['SrsLevel']) || 'n1'}`;
      const confirmationKey = 'support.remote.ai.modeAutonomousConfirm';
      const confirmation = this.transloco.translate(confirmationKey, {
        level: this.transloco.translate(levelKey),
      });
      const confirmed = await this.ask<boolean>(SlowConfirmDialogComponent, {
        title: this.transloco.translate('support.remote.ai.modeAutonomousConfirmTitle'),
        // Keep the level visible when a test or an offline shell has no catalog loaded.
        message: confirmation === confirmationKey ? `${confirmation} (${levelKey})` : confirmation,
        confirmLabel: this.transloco.translate('support.remote.ai.modeAutonomousConfirmAction'),
      });
      if (!confirmed) {
        const group = this.modeGroup();
        if (group) group.value = this.mode();
        return;
      }
    }
    this.modeBusy.set(true);
    try {
      await this.service.setMode(this.sessionUUID(), Number(session['SrsRevision']), value);
      this.snack.success(
        value === 'copilot'
          ? 'support.remote.ai.modeCopilotOn'
          : value === 'autonomous'
            ? 'support.remote.ai.modeAutonomousOn'
            : 'support.remote.ai.modeManualOn',
      );
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.ai.modeFailed', 6000);
      // The toggle already moved: put it back on the mode the session really has.
      const group = this.modeGroup();
      if (group) group.value = this.mode();
    } finally {
      this.modeBusy.set(false);
      this.sessionChanged.emit();
    }
  }

  async decide(proposal: RemoteProposal, decision: 'approve' | 'reject') {
    const result = await this.ask<ProposalDecisionResult>(
      SupportRemoteProposalDecisionDialogComponent,
      { proposal, decision } satisfies ProposalDecisionData,
    );
    if (!result || this.destroyed) return;
    this.busyProposal.set(proposal.SrpUUID);
    try {
      if (decision === 'approve') {
        const state = await this.service.approve(this.sessionUUID(), proposal, result.note);
        this.lastDecision = { uuid: proposal.SrpUUID, at: Date.now() };
        this.snack.success(
          state === 'awaiting'
            ? 'support.remote.proposal.awaitingCustomer'
            : 'support.remote.proposal.approved',
          state === 'awaiting' ? 7000 : undefined,
        );
      } else {
        await this.service.reject(this.sessionUUID(), proposal, result.note);
        this.snack.success('support.remote.proposal.rejected');
      }
    } catch (error) {
      this.snack.error(assistRequestErrorKey(error) || 'support.remote.proposal.failed', 7000);
    } finally {
      this.busyProposal.set('');
      await this.loadProposals(this.sessionUUID());
    }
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
