import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../../services/api.service';
import { SnackbarService } from '../../../../services/snackbar.service';
import { configurableCrudTestingModule } from '../../../../shared/crud/configurable-crud/configurable-crud-testing';
import { FileUploadProgress } from '../../../../shared/upload/file-upload-progress';
import { VoipPabxMediaFilesPage } from './media-files';
import { VoipPabxMediaFilesService } from './media-files.service';

describe('PABX media metadata and audio save', () => {
  let api: jasmine.SpyObj<ApiService>;
  let snack: jasmine.SpyObj<SnackbarService>;
  let media: jasmine.SpyObj<VoipPabxMediaFilesService>;
  const saved = { uuid: '11111111222243338444555555555555', name: 'Synthetic audio' };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put', 'delete']);
    api.get.and.resolveTo({ data: { items: [], total: 0 } });
    api.post.and.resolveTo({ data: { item: saved } });
    api.put.and.resolveTo({ data: { item: saved } });
    snack = jasmine.createSpyObj<SnackbarService>('SnackbarService', [
      'success',
      'error',
      'warning',
      'info',
    ]);
    media = jasmine.createSpyObj<VoipPabxMediaFilesService>('Media', ['uploadWithProgress']);
    const config = configurableCrudTestingModule({
      page: VoipPabxMediaFilesPage,
      api,
      snackbar: snack,
    });
    await TestBed.configureTestingModule({
      ...config,
      providers: [
        ...(config.providers ?? []),
        { provide: VoipPabxMediaFilesService, useValue: media },
      ],
    }).compileComponents();
  });

  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  async function open(
    file: File | null = new File(['audio'], 'synthetic.wav', { type: 'audio/wav' }),
  ) {
    const fixture = TestBed.createComponent(VoipPabxMediaFilesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    page.startCreate();
    fixture.detectChanges();
    await fixture.whenStable();
    page.setFieldValue('name', 'Synthetic audio');
    page.setFieldValue('pabxUUID', '11111111222243338444555555555556');
    page.setFieldValue('uploadFile', file);
    return { page, fixture };
  }

  const complete = () =>
    of({
      phase: 'completed',
      percent: 100,
      loadedBytes: 5,
      totalBytes: 5,
      speedBytesPerSecond: null,
      remainingSeconds: null,
      response: { data: { item: saved } },
    } as FileUploadProgress<any>);

  it('keeps identity after failure and retries without another create or false success', async () => {
    media.uploadWithProgress.and.returnValue(throwError(() => new Error('Upload rejected')));
    const { page } = await open();
    await page.saveItem();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(page.editingRecord()?.['uuid']).toBe(saved.uuid);
    expect(snack.success).not.toHaveBeenCalled();
    expect(snack.error).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.crud-form-dialog')).not.toBeNull();
    media.uploadWithProgress.and.returnValue(complete());
    await page.saveItem();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(media.uploadWithProgress.calls.mostRecent().args[0]).toBe(saved.uuid);
    expect(snack.success).toHaveBeenCalledTimes(1);
  });

  it('does not show success while the upload is in flight, and retains metadata on cancel', async () => {
    const progress = new Subject<FileUploadProgress<any>>();
    media.uploadWithProgress.and.returnValue(progress);
    const { page } = await open();
    const saving = page.saveItem();
    for (let n = 0; n < 10 && !page.fileUploadActive(); n++) await Promise.resolve();
    expect(page.fileUploadActive()).toBeTrue();
    expect(snack.success).not.toHaveBeenCalled();
    page.cancelFileUpload();
    await saving;
    expect(page.editingRecord()?.['uuid']).toBe(saved.uuid);
    expect(snack.warning).toHaveBeenCalledTimes(1);
    expect(snack.error).not.toHaveBeenCalled();
  });

  it('rejects oversized audio before creating metadata', async () => {
    const file = new File(['audio'], 'synthetic.wav');
    Object.defineProperty(file, 'size', { value: 50 * 1024 * 1024 + 1 });
    const { page } = await open(file);
    await page.saveItem();
    expect(api.post).not.toHaveBeenCalled();
    expect(page.fieldErrors().has('uploadFile')).toBeTrue();
  });

  it('supports metadata only', async () => {
    const { page } = await open(null);
    await page.saveItem();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(media.uploadWithProgress).not.toHaveBeenCalled();
    expect(snack.success).toHaveBeenCalledTimes(1);
  });

  it('Save/New retains the file on failure and only resets after a successful retry', async () => {
    media.uploadWithProgress.and.returnValue(throwError(() => new Error('Upload rejected')));
    const { page } = await open();
    await page.saveItem(true);
    expect(page.formValues()['uploadFile']).toBeInstanceOf(File);
    expect(page.formValues()['name']).toBe('Synthetic audio');
    media.uploadWithProgress.and.returnValue(complete());
    await page.saveItem(true);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(page.editingRecord()).toBeNull();
    expect(page.formValues()['uploadFile']).toBeNull();
    expect(page.isFormDialogOpen()).toBeTrue();
    expect(document.querySelectorAll('.crud-form-dialog').length).toBe(1);
  });
});
