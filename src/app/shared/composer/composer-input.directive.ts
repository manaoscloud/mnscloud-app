import { DestroyRef, Directive, DoCheck, ElementRef, inject, input, output } from '@angular/core';

/**
 * The textarea of a `.mns-composer` (styles in `src/styles/_composer.scss`): grows with its text up
 * to the CSS max height (six lines) and, with `mnsComposerInput` left on `enter`, sends on Enter
 * while Shift+Enter breaks the line. A page that owns its keyboard (quick replies, shortcuts) sets
 * `mnsComposerInput="none"` and keeps its own handler; the auto-grow still applies.
 */
@Directive({
  selector: 'textarea[mnsComposerInput]',
  standalone: true,
  host: {
    rows: '1',
    '(input)': 'resize()',
    '(keydown)': 'onKeydown($event)',
  },
})
export class MnsComposerInputDirective implements DoCheck {
  readonly mnsComposerInput = input<'enter' | 'none' | ''>('enter');
  readonly composerSend = output<void>();

  private readonly element = inject<ElementRef<HTMLTextAreaElement>>(ElementRef).nativeElement;
  private lastValue: string | null = null;
  private lastWidth = 0;

  constructor() {
    // A composer inside a hidden tab or panel cannot be measured: fit it again once it is shown.
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(() => {
      const width = this.element.clientWidth;
      if (width && width !== this.lastWidth) this.resize();
    });
    observer.observe(this.element);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  /** A value set by the page (cleared after sending, a quick reply) resizes too. */
  ngDoCheck(): void {
    if (this.element.value !== this.lastValue) this.resize();
  }

  resize(): void {
    const area = this.element;
    this.lastValue = area.value;
    this.lastWidth = area.clientWidth;
    // Hidden (display: none): scrollHeight is 0, keep the stylesheet height until it is shown.
    if (!area.clientWidth) {
      area.style.height = '';
      return;
    }
    area.style.height = 'auto';
    // scrollHeight counts the padding but not the border: convert it to the box-sizing in use.
    const style = getComputedStyle(area);
    const extra =
      style.boxSizing === 'border-box'
        ? parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
        : -(parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
    // `max-height` in the stylesheet caps it; below the cap the box fits the text exactly.
    area.style.height = `${area.scrollHeight + (extra || 0)}px`;
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.mnsComposerInput() === 'none') return;
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.defaultPrevented) {
      return;
    }
    event.preventDefault();
    this.composerSend.emit();
  }
}
