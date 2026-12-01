import { Component, computed, input, output } from '@angular/core';
import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { MatChipsModule, MatChipInputEvent } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { FieldHelpComponent } from './field-help';
import { FlagErrorStateMatcher } from './field-validation';
import { ListItemKind, listItemLabel, listPayload, validListItem } from './list-field-value';

/** Everything the list field shows; one object keeps the CRUD template bindings short. */
export type ListFieldConfig = {
  label?: string;
  help?: string;
  placeholder?: string;
  itemKind?: ListItemKind;
  value?: readonly unknown[];
  disabled?: boolean;
  invalid?: boolean;
  errorMessage?: string;
};

@Component({
  selector: 'mns-list-field',
  imports: [MatChipsModule, MatFormFieldModule, MatIconModule, TranslocoPipe, FieldHelpComponent],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>{{ label() }}</mat-label>
      <mat-chip-grid
        #grid
        [disabled]="disabled()"
        [errorStateMatcher]="matcher"
        [attr.aria-label]="label()"
      >
        @for (item of value(); track $index) {
          <mat-chip-row [disabled]="disabled()" (removed)="remove($index)">
            {{ itemLabel(item) }}
            <button
              matChipRemove
              type="button"
              [disabled]="disabled()"
              [attr.aria-label]="'Remove' | transloco"
            >
              <mat-icon>cancel</mat-icon>
            </button>
          </mat-chip-row>
        }
        <input
          [matChipInputFor]="grid"
          [matChipInputSeparatorKeyCodes]="separators"
          [matChipInputAddOnBlur]="true"
          [disabled]="disabled()"
          [placeholder]="placeholder() | transloco"
          [attr.aria-label]="label()"
          (matChipInputTokenEnd)="add($event)"
          (paste)="paste($event)"
          (input)="draftChanged($event)"
        />
      </mat-chip-grid>
      @if (help()) {
        <mns-field-help matIconSuffix [label]="label()" [text]="help()" />
      }
      <mat-error>{{ errorMessage() }}</mat-error>
    </mat-form-field>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      mat-form-field {
        width: 100%;
      }
      mat-chip-row {
        max-width: 100%;
      }
    `,
  ],
})
export class ListFieldComponent {
  readonly config = input<ListFieldConfig>({});
  readonly label = computed(() => this.config().label ?? '');
  readonly help = computed(() => this.config().help ?? '');
  readonly placeholder = computed(() => this.config().placeholder ?? 'form.list.placeholder');
  readonly itemKind = computed<ListItemKind>(() => this.config().itemKind ?? 'text');
  readonly value = computed<readonly unknown[]>(() => this.config().value ?? []);
  readonly disabled = computed(() => this.config().disabled ?? false);
  readonly invalid = computed(() => this.config().invalid ?? false);
  readonly errorMessage = computed(() => this.config().errorMessage ?? '');
  readonly valueChange = output<unknown[]>();
  readonly draftError = output<string | null>();
  readonly separators = [ENTER, COMMA];
  readonly matcher = new FlagErrorStateMatcher(() => this.invalid());
  readonly itemLabel = listItemLabel;

  draftChanged(event: Event): void {
    // A pending draft must not disappear when Save is triggered from the keyboard.
    const text = (event.target as HTMLInputElement).value.trim();
    this.draftError.emit(text ? 'form.list.pending' : null);
  }

  add(event: MatChipInputEvent): void {
    if (this.disabled()) return;
    if (this.addText(event.value)) event.chipInput.clear();
  }

  paste(event: ClipboardEvent): void {
    if (this.disabled()) return;
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/[,\r\n]/.test(text)) return;
    event.preventDefault();
    const input = event.target as HTMLInputElement;
    const combined =
      input.value.slice(0, input.selectionStart ?? input.value.length) +
      text +
      input.value.slice(input.selectionEnd ?? input.value.length);
    input.value = this.addText(combined) ? '' : combined;
  }

  private addText(text: string): boolean {
    const entries = text
      .split(/[,\r\n]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (entries.some((entry) => !validListItem(entry, this.itemKind()))) {
      this.draftError.emit('form.list.invalid.' + this.itemKind());
      return false;
    }
    if (entries.length)
      this.valueChange.emit([...this.value(), ...listPayload(entries, this.itemKind())]);
    this.draftError.emit(null);
    return true;
  }

  remove(index: number): void {
    if (!this.disabled()) this.valueChange.emit(this.value().filter((_, i) => i !== index));
  }
}
