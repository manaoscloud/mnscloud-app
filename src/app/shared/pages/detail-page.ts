import { Component, input, output } from '@angular/core';
import { PageShellComponent } from './page-shell';

@Component({
  selector: 'mns-detail-page',
  standalone: true,
  imports: [PageShellComponent],
  // `title` is an input holding an i18n key; drop the static host attribute so the browser does
  // not show the raw key as a native tooltip over the whole page.
  host: { '[attr.title]': 'null' },
  template: `
    <mns-page-shell
      [title]="title()"
      [description]="description()"
      [identity]="identity()"
      [recordId]="recordId()"
      [loading]="loading()"
      (refresh)="refresh.emit()"
    >
      <ng-content />
    </mns-page-shell>
  `,
})
export class DetailPageComponent {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly identity = input('');
  readonly recordId = input('');
  readonly loading = input(false);
  readonly refresh = output<void>();
}
