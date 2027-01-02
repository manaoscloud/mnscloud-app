import { TranslocoTestingModule } from '@jsverse/transloco';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { WebhostDnsSetupDialog } from './dns-setup-dialog';

const translations = {
  'webhost.dns.title': 'DNS setup', 'webhost.dns.description': 'Choose how this host should publish its DNS records.',
  'webhost.dns.mode': 'DNS mode', 'webhost.dns.modes.M1': 'Point records', 'webhost.dns.modes.M2': 'Delegate',
  'webhost.dns.modes.M3': 'Partial', 'webhost.dns.partialScope': 'Partial scope', 'webhost.dns.scope.site': 'Site',
  'webhost.dns.scope.email': 'Email', 'webhost.dns.detection': 'Provider detection', 'webhost.dns.status': 'Status',
  'webhost.dns.statuses.detected': 'Detected', 'webhost.dns.provider': 'Provider',
  'webhost.dns.providers.cloudflare': 'Cloudflare', 'webhost.dns.nameservers': 'Nameservers',
  'webhost.dns.verifyNow': 'Verify now', 'webhost.dns.expectedRecords': 'Expected records',
  'webhost.dns.copyAll': 'Copy all', 'webhost.dns.noRecords': 'No expected records.',
  'webhost.dns.pendingValue': 'Pending value', 'webhost.dns.fields.name': 'Name', 'webhost.dns.fields.fqdn': 'FQDN',
  'webhost.dns.fields.type': 'Type', 'webhost.dns.fields.value': 'Value', 'webhost.dns.fields.ttl': 'TTL',
  'webhost.dns.fields.priority': 'Priority', 'webhost.dns.copy.name': 'Copy record name',
  'webhost.dns.copy.fqdn': 'Copy record FQDN', 'webhost.dns.copy.type': 'Copy record type',
  'webhost.dns.copy.value': 'Copy record value', 'webhost.dns.copy.ttl': 'Copy record TTL',
  'webhost.dns.copy.priority': 'Copy record priority', 'webhost.dns.notes.pending_value': 'The value is pending hosting configuration.',
  'webhost.dns.notes.caa_letsencrypt': 'CAA must allow letsencrypt.org.', 'webhost.dns.guide': 'Provider guide',
  'webhost.dns.where': 'Where to edit', 'webhost.dns.cautions': 'Caution',
  'webhost.dns.unverifiedGuide': 'Path to confirm in the provider panel.', 'webhost.dnsGuides.cloudflare.title': 'Cloudflare',
  'webhost.dnsGuides.cloudflare.where': 'Cloudflare DNS', 'webhost.dnsGuides.cloudflare.steps.0': 'Open the DNS zone.',
  'webhost.dnsGuides.cloudflare.steps.1': 'Add the records.', 'webhost.dnsGuides.cloudflare.steps.2': 'Save the changes.',
  'webhost.dnsGuides.cloudflare.cautions.0': 'Do not delete unknown records.', 'webhost.dns.failed': 'Unable to load DNS setup.',
  Close: 'Close', Loading: 'Loading...',
};

const setup = {
  mode: 'M1' as const, partialScope: null, modesAvailable: ['M1', 'M2', 'M3'] as const,
  detection: { status: 'detected', providerKey: 'cloudflare', nameservers: ['ns1.cloudflare.com'], soaMname: 'ns1.cloudflare.com', domainConnect: false, checkedAt: null, requestedAt: null, errorCode: null },
  provider: { key: 'cloudflare', verified: true, proxyWarning: true },
  expectedRecords: [
    { key: 'site-a', service: 'site', type: 'A', name: '@', fqdn: 'example.com.', value: '198.51.100.10', ttl: 3600, required: true, notes: ['caa_letsencrypt'] },
    { key: 'site-aaaa', service: 'site', type: 'AAAA', name: '@', fqdn: 'example.com.', value: null, ttl: 3600, required: true, notes: ['pending_value'] },
  ],
  revision: '0123456789abcdef',
};

describe('webhost DNS setup dialog', () => {
  let api: jasmine.SpyObj<ApiService>;
  let snack: jasmine.SpyObj<SnackbarService>;
  let fixture: ComponentFixture<WebhostDnsSetupDialog>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'put', 'post']);
    api.get.and.resolveTo({ status: 'success', data: setup });
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', ['error', 'success']);
    await TestBed.configureTestingModule({
      imports: [WebhostDnsSetupDialog, TranslocoTestingModule.forRoot({
        langs: { en: translations }, translocoConfig: { availableLangs: ['en'], defaultLang: 'en' }, preloadLangs: true,
      })],
      providers: [
        { provide: ApiService, useValue: api }, { provide: SnackbarService, useValue: snack },
        { provide: MAT_DIALOG_DATA, useValue: { hostUuid: 'host-1' } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WebhostDnsSetupDialog);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  });

  it('loads provider state, nameservers, records, pending labels and copy controls', () => {
    expect(api.get).toHaveBeenCalledWith('hosting/webhost/hosts/host-1/dns-setup');
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Cloudflare'); expect(element.textContent).toContain('ns1.cloudflare.com');
    expect(element.textContent).toContain('Pending value'); expect(element.textContent).not.toContain('webhost.dns.pendingValue');
    expect(element.textContent).not.toContain('null'); expect(element.querySelector('mns-global-table')).not.toBeNull();
    expect(element.querySelector('[aria-label="DNS mode"]')).not.toBeNull();
    expect(fixture.componentInstance.availableModes()).toEqual(['M1', 'M2', 'M3']);
    expect(fixture.componentInstance.recordsTable.columns.map((column) => column.id)).toEqual(['name', 'fqdn', 'type', 'value', 'ttl', 'priority']);
    expect(fixture.componentInstance.recordsTable.columns.every((column) => column.copyable)).toBeTrue();
  });

  it('hides M2 when the API does not advertise delegation', async () => {
    fixture.componentInstance.setup.set({ ...setup, modesAvailable: ['M1', 'M3'] }); fixture.detectChanges();
    expect(fixture.componentInstance.availableModes()).toEqual(['M1', 'M3']);
  });

  it('supplies the default site scope when M3 is selected', async () => {
    api.put.and.resolveTo({ status: 'success', data: { ...setup, mode: 'M3', partialScope: 'site' } });
    await fixture.componentInstance.setMode('M3');
    expect(api.put).toHaveBeenCalledWith('hosting/webhost/hosts/host-1/dns-mode', { mode: 'M3', partialScope: 'site' });
  });

  it('shows the friendly mode-unavailable message for HTTP 409', async () => {
    api.put.and.callFake(async () => { throw { status: 409 }; }); await fixture.componentInstance.setMode('M2');
    expect(snack.error).toHaveBeenCalledWith('webhost.dns.modeUnavailable');
  });

  it('shows the friendly rate-limit message for HTTP 429', async () => {
    api.post.and.callFake(async () => { throw { status: 429 }; }); await fixture.componentInstance.verifyNow();
    expect(snack.error).toHaveBeenCalledWith('webhost.dns.tooSoon');
  });

  it('copies all expected records in DNS-friendly rows', () => {
    expect(fixture.componentInstance.copyAll(setup.expectedRecords)).toContain('@\tA\t198.51.100.10\t3600');
  });
});
