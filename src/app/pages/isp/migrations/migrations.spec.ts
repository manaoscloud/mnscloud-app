import { migrationApplyPayload, migrationDryRunPayload } from './migration-dialog';

describe('ISP migration request payloads', () => {
  it('keeps the spreadsheet text and source metadata for dry run', () => {
    expect(migrationDryRunPayload(' legacy ', 'customers.csv', 'external_id,name\n1,Ana', 'auth-1')).toEqual({
      source: 'spreadsheet', sourceKey: 'legacy', fileName: 'customers.csv', csv: 'external_id,name\n1,Ana', authenticationAccountUUID: 'auth-1',
    });
  });

  it('sends revision and the same CSV to apply', () => {
    expect(migrationApplyPayload('7', 'a,b\n1,2')).toEqual({ revision: 7, csv: 'a,b\n1,2' });
  });
});
