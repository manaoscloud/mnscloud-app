import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApiService } from '../../../services/api.service';
import { SnackbarService } from '../../../services/snackbar.service';
import { ConfigurableCrudPageBase, ConfigurableCrudRecord } from './configurable-crud-page-base';
import { configurableCrudTestingModule } from './configurable-crud-testing';
import { defineCrud } from './define-crud';

const config = defineCrud({
  endpoint: 'test/list-fields',
  uuidField: 'uuid',
  pageTitle: 'Items',
  pageDescription: 'List field tests.',
  initialValues: { ports: '[]', networks: [] },
  columns: [{ id: 'uuid', label: 'UUID', field: 'uuid' }],
  fields: [
    {
      key: 'ports',
      source: 'storedPorts',
      payloadKey: 'defaultPorts',
      label: 'Ports',
      type: 'list',
      listItem: 'port',
    },
    { key: 'networks', label: 'Networks', type: 'list', listItem: 'ip-cidr' },
  ],
});
@Component({ selector: 'app-list-test', template: '' })
class ListTestPage extends ConfigurableCrudPageBase<ConfigurableCrudRecord> {
  constructor() {
    super(config);
  }
  load(row: ConfigurableCrudRecord) {
    this.formValues.set(this.formValuesFromRecord(row));
  }
  payload() {
    return this['buildPayload']();
  }
  valid() {
    return this.validatePayload(this.payload());
  }
}

describe('Configurable CRUD list wire format', () => {
  let page: ListTestPage;
  beforeEach(async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    const snackbar = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    await TestBed.configureTestingModule(
      configurableCrudTestingModule({ page: ListTestPage, api, snackbar }),
    ).compileComponents();
    page = TestBed.createComponent(ListTestPage).componentInstance;
  });
  it('loads both record encodings and maps the payload key to native arrays', () => {
    page.load({ storedPorts: '["80", "10000-20000/udp"]', networks: ['192.0.2.0/24'] });
    expect(page.fieldValueArray('ports')).toEqual(['80', '10000-20000/udp']);
    expect(page.payload()).toEqual({
      defaultPorts: [80, '10000-20000/udp'],
      networks: ['192.0.2.0/24'],
    });
    expect(page.valid()).toBeTrue();
  });
  it('keeps optional empty lists as arrays', () => {
    page.load({ storedPorts: '[]', networks: [] });
    expect(page.payload()).toEqual({ defaultPorts: [], networks: [] });
    expect(page.valid()).toBeTrue();
  });
  it('blocks an invalid pending entry even when the stored list is valid', () => {
    page.load({ storedPorts: [80], networks: [] });
    page.setListDraftError(config.fields[0], 'form.list.invalid.port');
    expect(page.valid()).toBeFalse();
    expect(page.hasFieldError(config.fields[0])).toBeTrue();
    page.setListDraftError(config.fields[0], null);
    page.setFieldValue('ports', [443]);
    expect(page.valid()).toBeTrue();
  });
  it('rejects invalid stored entries without dropping them', () => {
    page.load({ storedPorts: [70000], networks: [] });
    expect(page.payload()['defaultPorts']).toEqual([70000]);
    expect(page.valid()).toBeFalse();
  });
});
