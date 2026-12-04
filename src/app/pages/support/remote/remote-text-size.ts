import { MNS_MENU } from '../../../shared/menu/mns-menu';
import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslocoPipe } from '@jsverse/transloco';
import { clampTextScale } from './remote-console-ux';

@Component({
  selector: 'mns-remote-text-size',
  imports: [...MNS_MENU, MatButtonModule, MatIconModule, MatMenuModule, TranslocoPipe],
  template: `
    <button
      mat-icon-button
      type="button"
      [matMenuTriggerFor]="sizeMenu"
      [attr.aria-label]="'support.remote.textSize.title' | transloco"
    >
      <mat-icon>text_fields</mat-icon>
    </button>
    <mat-menu #sizeMenu="matMenu" class="mns-menu mns-menu-compact">
      <button
        mat-menu-item
        mnsMenuItem
        keepOpen
        type="button"
        [disabled]="value() <= 85"
        (click)="change(-5)"
      >
        <mat-icon>remove</mat-icon>{{ 'support.remote.textSize.decrease' | transloco }}
      </button>
      <button mat-menu-item mnsMenuItem disabled>{{ value() }}%</button>
      <button
        mat-menu-item
        mnsMenuItem
        keepOpen
        type="button"
        [disabled]="value() >= 150"
        (click)="change(5)"
      >
        <mat-icon>add</mat-icon>{{ 'support.remote.textSize.increase' | transloco }}
      </button>
      <button mat-menu-item mnsMenuItem keepOpen type="button" (click)="valueChange.emit(100)">
        <mat-icon>restart_alt</mat-icon>{{ 'support.remote.textSize.reset' | transloco }}
      </button>
    </mat-menu>
  `,
})
export class RemoteTextSizeComponent {
  readonly value = input(100);
  readonly valueChange = output<number>();
  change(delta: number) {
    this.valueChange.emit(clampTextScale(this.value() + delta));
  }
}
