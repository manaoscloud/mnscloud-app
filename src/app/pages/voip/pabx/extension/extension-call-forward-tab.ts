import { CommonModule } from '@angular/common';
import { Component, InjectionToken, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import { FieldHelpComponent } from '../../../../shared/forms/field-help';
import { FieldInvalidDirective } from '../../../../shared/forms/field-invalid.directive';
import { ConfigurableCrudOption } from '../../../../shared/crud/configurable-crud/configurable-crud-page-base';
import {
  VoipPabxExtensionCallForwardPayload,
  VoipPabxExtensionFollowMeTarget,
} from './extension.service';

export const CALL_FORWARD_MIN_SECONDS = 10;
export const CALL_FORWARD_MAX_SECONDS = 60;
export const CALL_FORWARD_DEFAULT_SECONDS = 20;
export const FOLLOW_ME_MAX_TARGETS = 5;

export interface ExtensionCallForwardController {
  readonly loading: () => boolean;
  readonly loadError: () => string | null;
  readonly allowExternal: () => boolean;
  readonly targetOptions: () => readonly ConfigurableCrudOption[];
  readonly dnd: () => boolean;
  readonly alwaysTarget: () => string;
  readonly busyTarget: () => string;
  readonly noAnswerTarget: () => string;
  readonly noAnswerSeconds: () => number;
  readonly followMe: () => boolean;
  readonly followMeTargets: () => readonly VoipPabxExtensionFollowMeTarget[];
  readonly fieldErrors: () => Readonly<Record<string, string>>;
  readonly formError: () => string | null;
  setDnd(value: boolean): void;
  setAlwaysTarget(value: string): void;
  setBusyTarget(value: string): void;
  setNoAnswerTarget(value: string): void;
  setNoAnswerSeconds(value: unknown): void;
  setFollowMe(value: boolean): void;
  addFollowMeTarget(): void;
  removeFollowMeTarget(index: number): void;
  moveFollowMeTarget(index: number, delta: -1 | 1): void;
  updateFollowMeTarget(index: number, patch: Partial<VoipPabxExtensionFollowMeTarget>): void;
  reload(): void;
}

export const EXTENSION_CALL_FORWARD_CONTROLLER =
  new InjectionToken<ExtensionCallForwardController>('EXTENSION_CALL_FORWARD_CONTROLLER');

export function buildCallForwardPayload(input: {
  dnd: boolean;
  alwaysTarget: string;
  busyTarget: string;
  noAnswerTarget: string;
  noAnswerSeconds: number;
  followMe: boolean;
  followMeTargets: readonly VoipPabxExtensionFollowMeTarget[];
  revision: number | null;
}): VoipPabxExtensionCallForwardPayload {
  const trimOrNull = (value: string): string | null => {
    const trimmed = value.trim();
    return trimmed || null;
  };
  return {
    dnd: input.dnd,
    alwaysTarget: trimOrNull(input.alwaysTarget),
    busyTarget: trimOrNull(input.busyTarget),
    noAnswerTarget: trimOrNull(input.noAnswerTarget),
    noAnswerSeconds: Number(input.noAnswerSeconds) || CALL_FORWARD_DEFAULT_SECONDS,
    followMe: input.followMe,
    followMeTargets: input.followMeTargets.slice(0, FOLLOW_ME_MAX_TARGETS).map((item) => ({
      target: item.target.trim(),
      ringSeconds: Number(item.ringSeconds) || CALL_FORWARD_DEFAULT_SECONDS,
    })),
    revision: input.revision,
  };
}

@Component({
  selector: 'app-extension-call-forward-tab',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
    TranslocoPipe,
    FieldHelpComponent,
    FieldInvalidDirective,
  ],
  templateUrl: './extension-call-forward-tab.html',
  styleUrl: './extension-call-forward-tab.scss',
})
export class ExtensionCallForwardTabComponent {
  readonly controller = inject(EXTENSION_CALL_FORWARD_CONTROLLER);
  readonly minSeconds = CALL_FORWARD_MIN_SECONDS;
  readonly maxSeconds = CALL_FORWARD_MAX_SECONDS;
  readonly maxTargets = FOLLOW_ME_MAX_TARGETS;

  fieldError(key: string): string | null {
    return this.controller.fieldErrors()[key] ?? null;
  }

  onFollowMeSecondsInput(index: number, raw: string): void {
    const parsed = Number(raw);
    this.controller.updateFollowMeTarget(index, {
      ringSeconds: Number.isFinite(parsed) ? parsed : CALL_FORWARD_DEFAULT_SECONDS,
    });
  }
}
