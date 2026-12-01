import {
  buildVpsPlanConfigPayload,
  isCatalogSizeValidForRegion,
  parseDiskLimitsForm,
  planColumnCpu,
  planColumnDisk,
  planColumnRam,
  preservedPlanImage,
  shouldClearSpecsOnRegionChange,
} from './plans';
import {
  planDiskLimitsDetail,
  planDiskLimitsSummary,
  planHardwareSummary,
} from '../../shared/plan-specs';
import type { HostingVpsDiskLimits, VpsCatalogOption } from '../vps.types';

const VALID_LIMITS: HostingVpsDiskLimits = {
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

const t = (key: string, params?: Record<string, string | number>) =>
  `${key}(${Object.entries(params ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join(',')})`;

function catalogSize(id: string, regions: string[]): VpsCatalogOption {
  return { id, label: id, regions };
}

describe('VPS plans C4 and I3 helpers', () => {
  describe('region change spec preservation (C4)', () => {
    const doSizes: VpsCatalogOption[] = [
      catalogSize('s-1vcpu-1gb', ['nyc3', 'sfo3']),
      catalogSize('s-2vcpu-4gb', ['nyc3']),
    ];

    it('never clears specs for Proxmox or manual providers without a size catalog', () => {
      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'proxmox',
          catalogSizes: [],
          selectedSize: null,
          region: 'pve02',
        }),
      ).toBe(false);

      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'proxmox',
          catalogSizes: [],
          selectedSize: 'custom-size',
          region: 'auto',
        }),
      ).toBe(false);

      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'vmware_vcenter',
          catalogSizes: [],
          selectedSize: 'manual-small',
          region: 'dc-2',
        }),
      ).toBe(false);
    });

    it('keeps catalog size when still valid in the new region and clears only when invalid', () => {
      expect(isCatalogSizeValidForRegion(doSizes, 's-1vcpu-1gb', 'sfo3')).toBe(true);
      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'digitalocean',
          catalogSizes: doSizes,
          selectedSize: 's-1vcpu-1gb',
          region: 'sfo3',
        }),
      ).toBe(false);

      expect(isCatalogSizeValidForRegion(doSizes, 's-2vcpu-4gb', 'sfo3')).toBe(false);
      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'digitalocean',
          catalogSizes: doSizes,
          selectedSize: 's-2vcpu-4gb',
          region: 'sfo3',
        }),
      ).toBe(true);
    });

    it('accepts Lightsail availability zones matching the parent region', () => {
      const lightsailSizes: VpsCatalogOption[] = [catalogSize('nano_3_0', ['us-east-1'])];
      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'lightsail',
          catalogSizes: lightsailSizes,
          selectedSize: 'nano_3_0',
          region: 'us-east-1b',
        }),
      ).toBe(false);
      expect(
        shouldClearSpecsOnRegionChange({
          provider: 'lightsail',
          catalogSizes: lightsailSizes,
          selectedSize: 'nano_3_0',
          region: 'eu-west-1a',
        }),
      ).toBe(true);
    });
  });

  describe('image preservation and list columns (C4)', () => {
    it('preserves stored HvpImage on edit and returns null when absent', () => {
      expect(preservedPlanImage({ HvpImage: 'ubuntu-24-04' })).toBe('ubuntu-24-04');
      expect(preservedPlanImage({ HvpImage: '  ' })).toBeNull();
      expect(preservedPlanImage(null)).toBeNull();
    });

    it('formats CPU, RAM and Disk columns from HvpConfig', () => {
      const row = {
        HvpConfig: { cpu: 4, memoryMb: 8192, diskGb: 160 },
      };
      expect(planColumnCpu(row)).toBe('4 vCPU');
      expect(planColumnRam(row)).toBe('8 GB');
      expect(planColumnDisk(row)).toBe('160 GB');

      const jsonRow = {
        HvpConfig: JSON.stringify({ cpu: 1, memoryMb: 512, diskGb: 2048 }),
      };
      expect(planColumnCpu(jsonRow)).toBe('1 vCPU');
      expect(planColumnRam(jsonRow)).toBe('512 MB');
      expect(planColumnDisk(jsonRow)).toBe('2 TB');

      expect(planColumnCpu({ HvpConfig: null })).toBe('');
      expect(planColumnRam({ HvpConfig: { memoryMb: 0 } })).toBe('');
      expect(planColumnDisk({ HvpConfig: {} })).toBe('');
    });
  });

  describe('Proxmox diskLimits validation and payload (I3)', () => {
    it('omits diskLimits when all fields are empty', () => {
      const parsed = parseDiskLimitsForm({
        iopsRd: '',
        iopsWr: null,
        iopsRdMax: undefined,
        iopsWrMax: '',
        mbpsRd: '',
        mbpsWr: '',
        mbpsRdMax: '',
        mbpsWrMax: '',
        burstSeconds: '',
      });
      expect(parsed).toEqual({ ok: true, limits: null });

      const config = buildVpsPlanConfigPayload({
        payload: { cpu: 2, memoryMb: 4096, diskGb: 80 },
        existingConfig: { diskLimits: VALID_LIMITS },
        provider: 'proxmox',
        region: 'auto',
        size: null,
        sizeFamily: null,
        sizeCategory: null,
        notes: null,
      });
      expect('diskLimits' in config).toBe(false);
    });

    it('returns validation error for partial, non-integer, non-positive or invalid burst limits', () => {
      const partial = parseDiskLimitsForm({ iopsRd: '2000', iopsWr: '' });
      expect(partial).toEqual({
        ok: false,
        field: 'iopsWr',
        message: 'hostingVps.diskLimitsIncomplete',
      });

      const zero = parseDiskLimitsForm({ ...VALID_LIMITS, iopsRd: 0 });
      expect(zero).toEqual({
        ok: false,
        field: 'iopsRd',
        message: 'hostingVps.diskLimitsPositiveInteger',
      });

      const decimal = parseDiskLimitsForm({ ...VALID_LIMITS, mbpsWr: '50.5' });
      expect(decimal).toEqual({
        ok: false,
        field: 'mbpsWr',
        message: 'hostingVps.diskLimitsPositiveInteger',
      });

      const burstTooLong = parseDiskLimitsForm({ ...VALID_LIMITS, burstSeconds: 3601 });
      expect(burstTooLong).toEqual({
        ok: false,
        field: 'burstSeconds',
        message: 'hostingVps.diskLimitsBurstSecondsRange',
      });

      const burstBelowBase = parseDiskLimitsForm({ ...VALID_LIMITS, iopsWrMax: 500 });
      expect(burstBelowBase).toEqual({
        ok: false,
        field: 'iopsWrMax',
        message: 'hostingVps.diskLimitsBurstBelowSustained',
      });
    });

    it('sends diskLimits and clears informational diskIops for Proxmox only', () => {
      const proxmoxConfig = buildVpsPlanConfigPayload({
        payload: {
          cpu: 2,
          memoryMb: 4096,
          diskGb: 80,
          diskIops: 3000,
          diskIopsSource: 'measured',
          ...VALID_LIMITS,
        },
        existingConfig: null,
        provider: 'proxmox',
        region: 'auto',
        size: null,
        sizeFamily: null,
        sizeCategory: null,
        notes: null,
      });
      expect(proxmoxConfig.diskLimits).toEqual(VALID_LIMITS);
      expect(proxmoxConfig.diskIops).toBeNull();
      expect(proxmoxConfig.diskIopsSource).toBeNull();

      const doConfig = buildVpsPlanConfigPayload({
        payload: {
          cpu: 2,
          memoryMb: 4096,
          diskGb: 80,
          diskIops: 7500,
          diskIopsSource: 'provider',
          ...VALID_LIMITS,
        },
        existingConfig: { diskLimits: VALID_LIMITS },
        provider: 'digitalocean',
        region: 'nyc3',
        size: 's-2vcpu-4gb',
        sizeFamily: 'Basic',
        sizeCategory: 'Regular',
        notes: null,
      });
      expect('diskLimits' in doConfig).toBe(false);
      expect(doConfig.diskIops).toBe(7500);
      expect(doConfig.diskIopsSource).toBe('provider');
    });

    it('formats diskLimits summary and hardware summary in plan-specs', () => {
      expect(planDiskLimitsSummary(VALID_LIMITS, t)).toBe(
        'hostingPlanSpecs.diskLimitsIops(read=2000,write=1000) · ' +
          'hostingPlanSpecs.diskLimitsMbps(read=100,write=50)',
      );
      expect(planDiskLimitsSummary(null, t)).toBe('');

      const hardwareSummary = planHardwareSummary(
        { cpu: 2, memoryMb: 4096, diskGb: 80, diskType: 'ssd', diskLimits: VALID_LIMITS },
        t,
      );
      expect(hardwareSummary).not.toContain('hostingPlanSpecs.diskLimits');
      expect(hardwareSummary).toBe(
        'hostingPlanSpecs.cpu(count=2) · hostingPlanSpecs.memory(amount=4 GB) · ' +
          'hostingPlanSpecs.diskTyped(amount=80 GB,type=SSD)',
      );

      expect(planDiskLimitsDetail(VALID_LIMITS, t)).toBe(
        'hostingPlanSpecs.diskLimitsIops(read=2000,write=1000) · ' +
          'hostingPlanSpecs.diskLimitsMbps(read=100,write=50) · ' +
          'hostingPlanSpecs.diskLimitsBurst(summary=hostingPlanSpecs.diskLimitsIops(read=4000,write=2000) · ' +
          'hostingPlanSpecs.diskLimitsMbps(read=200,write=100),seconds=60)',
      );
    });
  });
});
