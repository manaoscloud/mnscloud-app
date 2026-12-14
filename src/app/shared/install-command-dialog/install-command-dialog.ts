import { ClipboardModule } from '@angular/cdk/clipboard';
import { Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { SnackbarService } from '../../services/snackbar.service';
import { ReportProblemButtonComponent } from '../support-report-dialog/report-problem-button';

export type InstallCommandDetail = {
  label: string;
  value: unknown;
  monospace?: boolean;
};

export type InstallCommandPart = {
  title: string;
  command: string;
};

export type InstallCommandSecondaryAction = {
  label: string;
  icon?: string;
  onClick: () => void;
};

export type InstallCommandDialogData = {
  title: string;
  description: string;
  warning: string;
  warnings?: string[];
  command?: string;
  parts?: InstallCommandPart[];
  details?: InstallCommandDetail[];
  secondaryAction?: InstallCommandSecondaryAction;
};

@Component({
  selector: 'mns-install-command-dialog',
  standalone: true,
  imports: [
    ReportProblemButtonComponent,
    ClipboardModule,
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    TranslocoPipe,
  ],
  templateUrl: './install-command-dialog.html',
  styleUrl: './install-command-dialog.scss',
})
export class InstallCommandDialogComponent {
  private readonly data = inject<InstallCommandDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });
  private readonly snack = inject(SnackbarService);

  readonly titleInput = input<string | null>(null, { alias: 'title' });
  readonly descriptionInput = input<string | null>(null, { alias: 'description' });
  readonly warningInput = input<string | null>(null, { alias: 'warning' });
  readonly commandInput = input<string | null>(null, { alias: 'command' });
  readonly partsInput = input<InstallCommandPart[] | null>(null, { alias: 'parts' });
  readonly detailsInput = input<InstallCommandDetail[] | null>(null, { alias: 'details' });
  readonly copied = output<boolean>();

  readonly titleText = computed(() => this.titleInput() ?? this.data?.title ?? '');
  readonly descriptionText = computed(
    () => this.descriptionInput() ?? this.data?.description ?? '',
  );
  readonly warningText = computed(() => this.warningInput() ?? this.data?.warning ?? '');
  readonly extraWarnings = computed(() => (this.data?.warnings ?? []).filter(Boolean));
  readonly commandText = computed(() => this.commandInput() ?? this.data?.command ?? '');
  readonly partsList = computed(() => this.partsInput() ?? this.data?.parts ?? []);
  readonly detailItems = computed(() => this.detailsInput() ?? this.data?.details ?? []);
  readonly secondaryAction = computed(() => this.data?.secondaryAction ?? null);
  readonly visibleDetails = computed(() =>
    this.detailItems().filter(
      (detail) => detail.value !== null && detail.value !== undefined && `${detail.value}` !== '',
    ),
  );

  notifyCopied(copied: boolean): void {
    copied
      ? this.snack.success('Install command copied.')
      : this.snack.error('Failed to copy install command.');
    this.copied.emit(copied);
  }
}
