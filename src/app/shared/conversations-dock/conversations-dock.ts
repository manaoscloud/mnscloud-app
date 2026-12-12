import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';

import { DockDragDirective } from '../dock-layout/dock-drag.directive';
import { DockHost } from '../dock-layout/dock-host';

import { ConversationsDockService } from './conversations-dock.service';

/**
 * Persistent Conversations panel of the App shell (desktop: floating panel; handset: full-screen
 * sheet with a focus trap). Minimizing only hides it: the client frame keeps running.
 */
@Component({
  selector: 'mns-conversations-dock',
  imports: [
    DockDragDirective,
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
export class ConversationsDock extends DockHost {
  readonly dock = inject(ConversationsDockService);
  readonly dockId = 'conversations' as const;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  onFrameLoad() {
    this.dock.attachFrame(this.frame()?.nativeElement.contentWindow ?? null);
  }
}
