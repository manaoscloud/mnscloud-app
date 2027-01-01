import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ElementRef, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AuthService } from '../../../services/auth.service';
import { SnackbarService } from '../../../services/snackbar.service';
import {
  formatSpeedTestBytes,
  formatSpeedTestDuration,
  formatSpeedTestMbps,
  formatSpeedTestMs,
  formatSpeedTestPlanSnapshot,
  formatSpeedTestTransferredBytes,
  subscriptionSpeedTestsCollection,
} from './subscription-speed-tests';
import { IspSubscriptionsPage } from './subscriptions';

const TEST_ENV_UUID = '11111111-1111-4111-8111-111111111111';

describe('ISP subscription speed tests collection', () => {
  it('formats latency, jitter, Mbps, bytes, duration, and contracted plan snapshot', () => {
    expect(formatSpeedTestMs(14)).toBe('14 ms');
    expect(formatSpeedTestMs(14.35)).toBe('14.3 ms');
    expect(formatSpeedTestMs(null)).toBe('—');

    expect(formatSpeedTestMbps(245.678)).toBe('245.68 Mbps');
    expect(formatSpeedTestMbps(null)).toBe('—');

    expect(formatSpeedTestBytes(512)).toBe('512 B');
    expect(formatSpeedTestBytes(2048)).toBe('2.0 KB');
    expect(formatSpeedTestBytes(10 * 1024 * 1024)).toBe('10.00 MB');
    expect(formatSpeedTestBytes(null)).toBe('—');

    expect(
      formatSpeedTestTransferredBytes({
        IstDownloadBytes: 10 * 1024 * 1024,
        IstUploadBytes: 5 * 1024 * 1024,
      }),
    ).toBe('↓ 10.00 MB · ↑ 5.00 MB');
    expect(formatSpeedTestTransferredBytes({})).toBe('—');

    expect(formatSpeedTestDuration(840)).toBe('840 ms');
    expect(formatSpeedTestDuration(4320)).toBe('4.32 s');
    expect(formatSpeedTestDuration(null)).toBe('—');

    expect(
      formatSpeedTestPlanSnapshot({
        IstPlanDownloadKbps: 300000,
        IstPlanUploadKbps: 150000,
      }),
    ).toBe('↓ 300 Mbps · ↑ 150 Mbps');
    expect(
      formatSpeedTestPlanSnapshot({
        planDownloadKbps: 512,
        planUploadKbps: 256,
      }),
    ).toBe('↓ 512 Kbps · ↑ 256 Kbps');
    expect(formatSpeedTestPlanSnapshot({})).toBe('—');
  });

  it('builds a read-only collection targeting GET /isp/subscriptions/:uuid/speed-tests with all required columns', () => {
    const collection = subscriptionSpeedTestsCollection((value) => `FMT(${String(value)})`);
    expect(collection.key).toBe('speedTests');
    expect(collection.endpoint('sub-123')).toBe('isp/subscriptions/sub-123/speed-tests');

    const config = collection.config?.('sub-123');
    expect(config).toBeDefined();
    expect(config?.endpoint).toBe('isp/subscriptions/sub-123/speed-tests');
    expect(config?.readOnly).toBeTrue();
    expect(config?.canCreate).toBeFalse();
    expect(config?.canEdit).toBeFalse();
    expect(config?.canDelete).toBeFalse();
    expect(config?.fields.length).toBe(0);

    const columnIds = config?.columns.map((c) => c.id) ?? [];
    expect(columnIds).toEqual([
      'createdAt',
      'latency',
      'jitter',
      'download',
      'upload',
      'planSpeed',
      'bytes',
      'duration',
      'userAgent',
    ]);

    const row = {
      IstUUID: 'st-1',
      IstDateCreated: '2026-12-28T12:00:00Z',
      IstLatencyMs: 12.5,
      IstJitterMs: 2.1,
      IstDownloadMbps: 298.4,
      IstUploadMbps: 149.2,
      IstPlanDownloadKbps: 300000,
      IstPlanUploadKbps: 150000,
      IstDownloadBytes: 10 * 1024 * 1024,
      IstUploadBytes: 5 * 1024 * 1024,
      IstDurationMs: 3450,
      IstUserAgent: 'Chrome/131.0',
    };
    const translate = (key: string) => key;
    const byId = new Map(config?.columns.map((c) => [c.id, c]));

    expect(byId.get('createdAt')?.value?.(row, translate, {})).toBe('FMT(2026-12-28T12:00:00Z)');
    expect(byId.get('latency')?.value?.(row, translate, {})).toBe('12.5 ms');
    expect(byId.get('jitter')?.value?.(row, translate, {})).toBe('2.1 ms');
    expect(byId.get('download')?.value?.(row, translate, {})).toBe('298.40 Mbps');
    expect(byId.get('upload')?.value?.(row, translate, {})).toBe('149.20 Mbps');
    expect(byId.get('planSpeed')?.value?.(row, translate, {})).toBe('↓ 300 Mbps · ↑ 150 Mbps');
    expect(byId.get('bytes')?.value?.(row, translate, {})).toBe('↓ 10.00 MB · ↑ 5.00 MB');
    expect(byId.get('duration')?.value?.(row, translate, {})).toBe('3.45 s');
    expect(byId.get('userAgent')?.value?.(row, translate, {})).toBe('Chrome/131.0');
  });

  it('registers the read-only speedTests related collection on IspSubscriptionsPage', () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { 'en-US': {} },
          translocoConfig: { availableLangs: ['en-US'], defaultLang: 'en-US' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: signal({
              uuid: 'user-1',
              EnvironmentUUID: TEST_ENV_UUID,
              permissions: ['tenant.isp.subscriptions.read'],
            }),
            sessionGeneration: signal(1),
            isLoggedIn: () => true,
          },
        },
        {
          provide: SnackbarService,
          useValue: {
            success: jasmine.createSpy('success'),
            error: jasmine.createSpy('error'),
            warning: jasmine.createSpy('warning'),
          },
        },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll']) },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      ],
    });

    const http = TestBed.inject(HttpTestingController);
    const page = TestBed.runInInjectionContext(() => new IspSubscriptionsPage());
    const speedTests = page.relatedCollections().find((c) => c.key === 'speedTests');
    expect(speedTests).toBeDefined();
    expect(speedTests?.endpoint('sub-999')).toBe('isp/subscriptions/sub-999/speed-tests');
    expect(speedTests?.config?.('sub-999').readOnly).toBeTrue();

    for (const req of http.match(() => true)) {
      req.flush({ data: { items: [] } });
    }
    http.verify();
  });
});
