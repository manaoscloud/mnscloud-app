import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, ElementRef, inject, input, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { ConversationsDockService } from './conversations-dock.service';

/**
 * Persistent Conversations panel of the App shell (desktop: floating panel; handset: full-screen
 * sheet with a focus trap). Minimizing only hides it: the client frame keeps running.
 */
@Component({
  selector: 'mns-conversations-dock',
  imports: [
    CdkTrapFocus,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
  templateUrl: './conversations-dock.html',
  styleUrl: './conversations-dock.scss',
})
export class ConversationsDock {
  readonly dock = inject(ConversationsDockService);
  readonly handset = input(false);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  onFrameLoad() {
    this.dock.attachFrame(this.frame()?.nativeElement.contentWindow ?? null);
  }
}
