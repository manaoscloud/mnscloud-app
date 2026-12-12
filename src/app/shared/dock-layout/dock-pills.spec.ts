import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { ApiService } from '../../services/api.service';
import { ConversationsDockService } from '../conversations-dock/conversations-dock.service';
import { PhoneDockService } from '../phone-dock/phone-dock.service';
import { DockPills, formatCallDuration } from './dock-pills';

describe('DockPills', () => {
  const call = {
    direction: 'incoming' as const,
    remote: '+5592999990000',
    established: true,
    answerable: false,
    muted: false,
  };
  let phone: {
    mounted: ReturnType<typeof signal<boolean>>;
    visible: ReturnType<typeof signal<boolean>>;
    ringing: ReturnType<typeof signal<boolean>>;
    state: ReturnType<typeof signal<unknown>>;
    currentCall: ReturnType<typeof signal<unknown>>;
    open: jasmine.Spy;
    answer: jasmine.Spy;
    hangup: jasmine.Spy;
    mute: jasmine.Spy;
  };
  let conversations: {
    available: ReturnType<typeof signal<boolean>>;
    state: ReturnType<typeof signal<string>>;
    badge: ReturnType<typeof signal<number>>;
    open: jasmine.Spy;
  };

  async function render() {
    await TestBed.configureTestingModule({
      imports: [
        DockPills,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: ApiService,
          useValue: { get: () => Promise.resolve({ data: {} }), put: () => Promise.resolve({}) },
        },
        { provide: PhoneDockService, useValue: phone },
        { provide: ConversationsDockService, useValue: conversations },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(DockPills);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    phone = {
      mounted: signal(true),
      visible: signal(false),
      ringing: signal(false),
      state: signal({ signedIn: true, registration: 'registered', account: '1001', call: null }),
      currentCall: signal(null),
      open: jasmine.createSpy('open'),
      answer: jasmine.createSpy('answer'),
      hangup: jasmine.createSpy('hangup'),
      mute: jasmine.createSpy('mute'),
    };
    conversations = {
      available: signal(true),
      state: signal('minimized'),
      badge: signal(3),
      open: jasmine.createSpy('open'),
    };
  });

  it('formats call durations', () => {
    expect(formatCallDuration(5)).toBe('0:05');
    expect(formatCallDuration(125)).toBe('2:05');
    expect(formatCallDuration(3725)).toBe('1:02:05');
  });

  it('shows a pill per minimized panel and restores it on click', async () => {
    const fixture = await render();
    const host: HTMLElement = fixture.nativeElement;
    const mains = host.querySelectorAll<HTMLButtonElement>('.dock-pill-main');

    expect(mains.length).toBe(2);
    expect(host.querySelector('.dock-pill-badge')?.textContent?.trim()).toBe('3');
    mains[0].click();
    mains[1].click();
    expect(conversations.open).toHaveBeenCalled();
    expect(phone.open).toHaveBeenCalled();
  });

  it('hides the pills of open panels', async () => {
    phone.visible.set(true);
    conversations.state.set('open');
    const fixture = await render();

    expect(fixture.nativeElement.querySelectorAll('.dock-pill').length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).classList).toContain('is-empty');
  });

  it('controls the call from the phone pill without opening the panel', async () => {
    conversations.state.set('closed');
    phone.state.set({ signedIn: true, registration: 'registered', account: '1001', call });
    phone.currentCall.set({ matches: ['ACME Ltda'], remote: call.remote });
    const fixture = await render();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.dock-pill-text strong')?.textContent).toContain('ACME Ltda');
    expect(host.querySelector('.dock-pill-text span')?.textContent).toMatch(/0:0\d/);
    const buttons = host.querySelectorAll<HTMLButtonElement>(
      '.dock-pill > button[mat-icon-button]',
    );
    buttons[0].click();
    buttons[1].click();
    expect(phone.mute).toHaveBeenCalledWith(true);
    expect(phone.hangup).toHaveBeenCalled();
    expect(phone.open).not.toHaveBeenCalled();
  });

  it('offers answer while ringing and opens the panel on answer', async () => {
    conversations.state.set('closed');
    phone.ringing.set(true);
    phone.state.set({
      signedIn: true,
      registration: 'registered',
      account: '1001',
      call: { ...call, established: false, answerable: true },
    });
    const fixture = await render();
    const answer = fixture.nativeElement.querySelector('.dock-pill-answer') as HTMLButtonElement;

    answer.click();
    expect(phone.answer).toHaveBeenCalled();
    expect(phone.open).toHaveBeenCalled();
  });
});
