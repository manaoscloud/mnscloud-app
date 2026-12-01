import { canApplyDiskLimitsToInstance, executeApplyInstanceDiskLimits } from './instances';
import { planDiskLimitsDetail } from '../../shared/plan-specs';

describe('VPS instance disk limits action and runtime display', () => {
  const baseRow = {
    HviUUID: 'INST-1',
    HviName: 'app-01',
    HviExternalId: '123',
    HviAdoptedAt: null,
    HostingVpsPlanHvpUUID: 'PLAN-42',
    HviConfig: { proxmoxNode: 'pve01' },
  };

  const t = (key: string, params?: Record<string, string | number>) => {
    if (key === 'hostingPlanSpecs.diskLimitsIops') {
      return `${params?.['read']}/${params?.['write']} IOPS`;
    }
    if (key === 'hostingPlanSpecs.diskLimitsMbps') {
      return `${params?.['read']}/${params?.['write']} MB/s`;
    }
    if (key === 'hostingPlanSpecs.diskLimitsBurst') {
      return `Burst ${params?.['summary']} (${params?.['seconds']} s)`;
    }
    if (key === 'hostingVps.applyDiskLimitsConfirmWithLimits') {
      return `apply:${params?.['name']}:${params?.['limits']}`;
    }
    if (key === 'hostingVps.applyDiskLimitsConfirmClear') {
      return `clear:${params?.['name']}`;
    }
    if (key === 'hostingVps.applyDiskLimitsSuccess') {
      return `ok:${params?.['limits']}`;
    }
    return key;
  };

  const fullLimits = {
    iopsRd: 2000,
    iopsWr: 1000,
    iopsRdMax: 4000,
    iopsWrMax: 2000,
    mbpsRd: 100,
    mbpsWr: 50,
    mbpsRdMax: 200,
    mbpsWrMax: 100,
    burstSeconds: 60,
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
    expect(planDiskLimitsDetail(fullLimits, t)).toBe(
      '2000/1000 IOPS · 100/50 MB/s · Burst 4000/2000 IOPS · 200/100 MB/s (60 s)',
    );

    expect(planDiskLimitsDetail(null, t)).toBe('');
  });

  it('loads the plan by UUID before confirming and shows its actual limits', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: {
        item: {
          HvpUUID: 'PLAN-42',
          HvpConfig: JSON.stringify({ cpu: 4, diskLimits: fullLimits }),
        },
      },
    });
    const post = jasmine.createSpy('post').and.resolveTo({
      data: { diskLimits: fullLimits },
    });
    const confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    const setMutating = jasmine.createSpy('setMutating');
    const notifySuccess = jasmine.createSpy('notifySuccess');
    const notifyError = jasmine.createSpy('notifyError');
    const refreshList = jasmine.createSpy('refreshList');

    await executeApplyInstanceDiskLimits(baseRow, {
      instanceUUID: 'INST-1',
      api: { get, post },
      confirm,
      setMutating,
      notifySuccess,
      notifyError,
      errorMessage: () => '',
      refreshList,
      t,
    });

    expect(get).toHaveBeenCalledOnceWith('system/hosting/vps/plans/PLAN-42');
    expect(confirm).toHaveBeenCalledOnceWith(
      'hostingVps.applyDiskLimits',
      'apply:app-01:2000/1000 IOPS · 100/50 MB/s',
      'hostingVps.applyDiskLimitsConfirmButton',
    );
    expect(post).toHaveBeenCalledOnceWith(
      'system/hosting/vps/instances/INST-1/disk-limits/apply',
      {},
    );
    expect(notifySuccess).toHaveBeenCalledOnceWith('ok:2000/1000 IOPS · 100/50 MB/s');
    expect(notifyError).not.toHaveBeenCalled();
    expect(refreshList).toHaveBeenCalledTimes(1);
    expect(setMutating.calls.allArgs()).toEqual([[true], [false], [true], [false]]);
  });

  it('confirms removal only when the loaded plan genuinely defines no disk limits', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: {
        item: {
          HvpUUID: 'PLAN-42',
          HvpConfig: { cpu: 2, memoryMb: 2048 },
        },
      },
    });
    const post = jasmine.createSpy('post').and.resolveTo({
      data: { diskLimits: null },
    });
    const confirm = jasmine.createSpy('confirm').and.resolveTo(true);
    const notifySuccess = jasmine.createSpy('notifySuccess');
    const notifyError = jasmine.createSpy('notifyError');
    const refreshList = jasmine.createSpy('refreshList');

    await executeApplyInstanceDiskLimits(baseRow, {
      instanceUUID: 'INST-1',
      api: { get, post },
      confirm,
      setMutating: () => {},
      notifySuccess,
      notifyError,
      errorMessage: () => '',
      refreshList,
      t,
    });

    expect(get).toHaveBeenCalledOnceWith('system/hosting/vps/plans/PLAN-42');
    expect(confirm).toHaveBeenCalledOnceWith(
      'hostingVps.applyDiskLimits',
      'clear:app-01',
      'hostingVps.applyDiskLimitsConfirmButton',
    );
    expect(post).toHaveBeenCalledOnceWith(
      'system/hosting/vps/instances/INST-1/disk-limits/apply',
      {},
    );
    expect(notifySuccess).toHaveBeenCalledOnceWith('hostingVps.applyDiskLimitsCleared');
    expect(notifyError).not.toHaveBeenCalled();
    expect(refreshList).toHaveBeenCalledTimes(1);
  });

  it('shows an error and skips confirmation and POST when loading the plan fails', async () => {
    const get = jasmine.createSpy('get').and.rejectWith(new Error('plan unavailable'));
    const post = jasmine.createSpy('post');
    const confirm = jasmine.createSpy('confirm');
    const setMutating = jasmine.createSpy('setMutating');
    const notifyError = jasmine.createSpy('notifyError');
    const refreshList = jasmine.createSpy('refreshList');

    await executeApplyInstanceDiskLimits(baseRow, {
      instanceUUID: 'INST-1',
      api: { get, post },
      confirm,
      setMutating,
      notifySuccess: () => {},
      notifyError,
      errorMessage: (error) => (error as Error).message,
      refreshList,
      t,
    });

    expect(get).toHaveBeenCalledOnceWith('system/hosting/vps/plans/PLAN-42');
    expect(notifyError).toHaveBeenCalledOnceWith('plan unavailable');
    expect(confirm).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(refreshList).not.toHaveBeenCalled();
    expect(setMutating.calls.allArgs()).toEqual([[true], [false]]);
  });

  it('shows an error and skips confirmation and POST when the plan response has no item or no plan UUID', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({ data: { item: null } });
    const post = jasmine.createSpy('post');
    const confirm = jasmine.createSpy('confirm');
    const notifyError = jasmine.createSpy('notifyError');

    await executeApplyInstanceDiskLimits(baseRow, {
      instanceUUID: 'INST-1',
      api: { get, post },
      confirm,
      setMutating: () => {},
      notifySuccess: () => {},
      notifyError,
      errorMessage: () => '',
      refreshList: () => {},
      t,
    });

    expect(get).toHaveBeenCalledOnceWith('system/hosting/vps/plans/PLAN-42');
    expect(notifyError).toHaveBeenCalledOnceWith('hostingVps.applyDiskLimitsPlanLoadError');
    expect(confirm).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();

    notifyError.calls.reset();
    get.calls.reset();
    await executeApplyInstanceDiskLimits(
      { ...baseRow, HostingVpsPlanHvpUUID: '' },
      {
        instanceUUID: 'INST-1',
        api: { get, post },
        confirm,
        setMutating: () => {},
        notifySuccess: () => {},
        notifyError,
        errorMessage: () => '',
        refreshList: () => {},
        t,
      },
    );

    expect(get).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledOnceWith('hostingVps.applyDiskLimitsPlanLoadError');
    expect(confirm).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('does not call POST when the user cancels confirmation', async () => {
    const get = jasmine.createSpy('get').and.resolveTo({
      data: {
        item: {
          HvpUUID: 'PLAN-42',
          HvpConfig: { diskLimits: fullLimits },
        },
      },
    });
    const post = jasmine.createSpy('post');
    const confirm = jasmine.createSpy('confirm').and.resolveTo(false);
    const refreshList = jasmine.createSpy('refreshList');

    await executeApplyInstanceDiskLimits(baseRow, {
      instanceUUID: 'INST-1',
      api: { get, post },
      confirm,
      setMutating: () => {},
      notifySuccess: () => {},
      notifyError: () => {},
      errorMessage: () => '',
      refreshList,
      t,
    });

    expect(get).toHaveBeenCalledOnceWith('system/hosting/vps/plans/PLAN-42');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();
    expect(refreshList).not.toHaveBeenCalled();
  });
});
