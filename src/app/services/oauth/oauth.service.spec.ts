import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ApiService } from '../api.service';
import { OauthService } from './oauth.service';

describe('OauthService', () => {
  let service: OauthService;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'delete']);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        OauthService,
        { provide: ApiService, useValue: api },
      ],
    });
    service = TestBed.inject(OauthService);
  });

  it('reads consent request metadata with encoded request parameter', async () => {
    api.get.and.resolveTo({
      data: {
        clientName: 'Claude Desktop',
        clientUri: 'https://claude.ai',
        logoUri: 'https://claude.ai/logo.png',
        redirectHost: 'claude.ai',
        scopes: ['mcp:read', 'mcp:write'],
        environmentUUID: '00000000-0000-0000-0000-000000000001',
      },
    });

    const data = await service.getConsentRequest('req_123');
    expect(api.get).toHaveBeenCalledWith('oauth/consent?request=req_123', { silent: true });
    expect(data.clientName).toBe('Claude Desktop');
    expect(data.scopes).toEqual(['mcp:read', 'mcp:write']);
  });

  it('submits consent decision and returns redirectUrl', async () => {
    api.post.and.resolveTo({
      data: { redirectUrl: 'https://claude.ai/callback?code=abc' },
    });

    const result = await service.submitConsentDecision({
      request: 'req_123',
      approve: true,
      write: true,
    });
    expect(api.post).toHaveBeenCalledWith(
      'oauth/consent',
      { request: 'req_123', approve: true, write: true },
      { silent: true },
    );
    expect(result.redirectUrl).toBe('https://claude.ai/callback?code=abc');
  });

  it('lists grants for current user or all in tenant and revokes a grant', async () => {
    api.get.and.resolveTo({
      data: {
        items: [{ uuid: 'g-1', clientName: 'Cursor', redirectHost: 'cursor.com' }],
        total: 1,
        limit: 50,
        offset: 0,
      },
    });
    api.delete.and.resolveTo({});

    const mine = await service.listGrants();
    expect(api.get).toHaveBeenCalledWith('oauth/grants');
    expect(mine.items.length).toBe(1);

    await service.listGrants({ all: true });
    expect(api.get).toHaveBeenCalledWith('oauth/grants?all=1');

    await service.revokeGrant('g-1');
    expect(api.delete).toHaveBeenCalledWith('oauth/grants/g-1');
  });
});
