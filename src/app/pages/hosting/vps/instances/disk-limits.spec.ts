import { canApplyDiskLimitsToInstance } from './instances';
import { planDiskLimitsDetail } from '../../shared/plan-specs';

describe('VPS instance disk limits action and runtime display', () => {
  const baseRow = {
    HviUUID: 'INST-1',
    HviName: 'app-01',
    HviExternalId: '123',
    HviAdoptedAt: null,
    HviConfig: { proxmoxNode: 'pve01' },
  };

  it('offers apply action only for platform master on linked non-adopted Proxmox instances', () => {
    expect(
      canApplyDiskLimitsToInstance(baseRow, {
        isPlatformMasterUser: true,
        provider: 'proxmox',
      }),
    ).toBe(true);

    expect(
      canApplyDiskLimitsToInstance(baseRow, {
        isPlatformMasterUser: false,
        provider: 'proxmox',
      }),
    ).toBe(false);

    expect(
      canApplyDiskLimitsToInstance(baseRow, {
        isPlatformMasterUser: true,
        provider: 'digitalocean',
      }),
    ).toBe(false);

    expect(
      canApplyDiskLimitsToInstance(
        { ...baseRow, HviExternalId: null },
        { isPlatformMasterUser: true, provider: 'proxmox' },
      ),
    ).toBe(false);
  });

  it('excludes adopted instances regardless of how adoption is marked', () => {
    expect(
      canApplyDiskLimitsToInstance(
        { ...baseRow, HviAdoptedAt: '2026-11-12T10:00:00Z' },
        { isPlatformMasterUser: true, provider: 'proxmox' },
      ),
    ).toBe(false);

    expect(
      canApplyDiskLimitsToInstance(
        { ...baseRow, HviConfig: { adopted: { node: 'pve01' } } },
        { isPlatformMasterUser: true, provider: 'proxmox' },
      ),
    ).toBe(false);

    expect(
      canApplyDiskLimitsToInstance(baseRow, {
        isPlatformMasterUser: true,
        provider: 'proxmox',
        planConfig: { platformAdopted: 1 } as unknown as Record<string, unknown>,
      }),
    ).toBe(false);
  });

  it('formats runtime diskLimits when present and returns empty string when absent', () => {
    const t = (key: string, params?: Record<string, string | number>) => {
      if (key === 'hostingPlanSpecs.diskLimitsIops') return `${params?.['read']}/${params?.['write']} IOPS`;
      if (key === 'hostingPlanSpecs.diskLimitsMbps') return `${params?.['read']}/${params?.['write']} MB/s`;
      if (key === 'hostingPlanSpecs.diskLimitsBurst')
        return `Burst ${params?.['summary']} (${params?.['seconds']} s)`;
      return key;
    };

    expect(
      planDiskLimitsDetail(
        {
          iopsRd: 2000,
          iopsWr: 1000,
          iopsRdMax: 4000,
          iopsWrMax: 2000,
          mbpsRd: 100,
          mbpsWr: 50,
          mbpsRdMax: 200,
          mbpsWrMax: 100,
          burstSeconds: 60,
        },
        t,
      ),
    ).toBe('2000/1000 IOPS · 100/50 MB/s · Burst 4000/2000 IOPS · 200/100 MB/s (60 s)');

    expect(planDiskLimitsDetail(null, t)).toBe('');
  });
});
