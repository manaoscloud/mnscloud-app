import { TranslocoTestingModule } from '@jsverse/transloco';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { WebhostDnsSetupDialog } from './dns-setup-dialog';

const setup = {
  mode: 'M1' as const,
  partialScope: null,
  modesAvailable: ['M1', 'M2', 'M3'] as const,
  detection: {
    status: 'detected', providerKey: 'cloudflare', nameservers: ['ns1.cloudflare.com'],
    soaMname: 'ns1.cloudflare.com', domainConnect: false, checkedAt: null, requestedAt: null, errorCode: null,
  },
  provider: { key: 'cloudflare', verified: true, proxyWarning: true },
  expectedRecords: [{
    key: 'site-a', service: 'site', type: 'A', name: '@', fqdn: 'example.com.', value: '198.51.100.10',
    ttl: 3600, required: true, notes: ['caa_letsencrypt'],
  }],
  revision: '0123456789abcdef',
};

describe('webhost DNS setup dialog', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<WebhostDnsSetupDialog>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'put', 'post']);
    api.get.and.resolveTo({ data: setup });
    await TestBed.configureTestingModule({
      imports: [WebhostDnsSetupDialog, TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: SnackbarService, useValue: jasmine.createSpyObj('SnackbarService', ['error', 'success']) },
        { provide: MAT_DIALOG_DATA, useValue: { hostUuid: 'host-1' } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WebhostDnsSetupDialog);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('loads the DNS setup, provider state, expected records and copy controls', () => {
    expect(api.get).toHaveBeenCalledWith('hosting/webhost/hosts/host-1/dns-setup');
    expect(fixture.nativeElement.textContent).toContain('example.com.');
    expect(fixture.nativeElement.textContent).toContain('webhost.dnsGuides.cloudflare.title');
    expect(fixture.nativeElement.querySelector('mns-global-table')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[aria-label="webhost.dns.mode"]')).toBeTruthy();
  });

  it('copies all expected records in DNS-friendly rows', () => {
    expect(fixture.componentInstance.copyAll(setup.expectedRecords)).toContain('@\tA\t198.51.100.10\t3600');
  });
});
