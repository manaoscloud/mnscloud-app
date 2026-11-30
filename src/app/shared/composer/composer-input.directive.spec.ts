import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { MnsComposerInputDirective } from './composer-input.directive';

@Component({
  standalone: true,
  imports: [MnsComposerInputDirective],
  template: `
    <textarea class="enter" mnsComposerInput (composerSend)="sent.set(sent() + 1)"></textarea>
    <textarea class="none" mnsComposerInput="none" (composerSend)="sent.set(sent() + 1)"></textarea>
  `,
})
class HostComponent {
  readonly sent = signal(0);
}

function press(area: HTMLTextAreaElement, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
  area.dispatchEvent(event);
  return event;
}

describe('MnsComposerInputDirective', () => {
  let host: HostComponent;
  let enter: HTMLTextAreaElement;
  let none: HTMLTextAreaElement;

  beforeEach(() => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    host = fixture.componentInstance;
    enter = fixture.nativeElement.querySelector('textarea.enter');
    none = fixture.nativeElement.querySelector('textarea.none');
  });

  it('sends on Enter and keeps the newline out of the text', () => {
    const event = press(enter, {});
    expect(host.sent()).toBe(1);
    expect(event.defaultPrevented).toBeTrue();
  });

  it('breaks the line on Shift+Enter', () => {
    const event = press(enter, { shiftKey: true });
    expect(host.sent()).toBe(0);
    expect(event.defaultPrevented).toBeFalse();
  });

  it('leaves the keyboard to the page when set to none', () => {
    press(none, {});
    expect(host.sent()).toBe(0);
  });

  it('starts on one row and grows with its text', () => {
    expect(enter.getAttribute('rows')).toBe('1');
    enter.style.maxHeight = 'none';
    enter.value = 'a';
    enter.dispatchEvent(new Event('input'));
    const oneLine = parseFloat(enter.style.height);
    enter.value = 'a\nb\nc\nd';
    enter.dispatchEvent(new Event('input'));
    expect(parseFloat(enter.style.height)).toBeGreaterThan(oneLine * 2);
    expect(enter.scrollHeight).toBeLessThanOrEqual(enter.clientHeight + 1);
  });
});
