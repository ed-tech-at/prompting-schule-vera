
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Create mocks before importing the module under test.
const mocks = vi.hoisted(() => ({
  getCookiePath: vi.fn(() => '/app'),
  withBase: vi.fn((path: string) => `/base${path}`),
  env: {
    KEYCLOAK_CLIENT_SECRET: undefined as string | undefined
  }
}));

vi.mock('$lib/server/subfolder', () => ({
  getCookiePath: mocks.getCookiePath,
  withBase: mocks.withBase
}));

vi.mock('$env/dynamic/private', () => ({
  env: mocks.env
}));

import { load } from './+page.server';

function createEvent(jwt: string | undefined = 'test-jwt-token') {
  const cookies = {
    get: vi.fn().mockReturnValue(jwt),
    set: vi.fn()
  };

  const event = {
    cookies,
    url: new URL('http://localhost/logout')
  } as unknown as Parameters<typeof load>[0];

  return { event, cookies };
}

describe('Logout page server load', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.env.KEYCLOAK_CLIENT_SECRET = undefined;

    mocks.getCookiePath.mockReturnValue('/app');
    mocks.withBase.mockImplementation(
      (path: string) => `/base${path}`
    );
  });

  describe('JWT cookie handling', () => {
    it('should read the JWT cookie', async () => {
      const { event, cookies } = createEvent();

      await load(event);

      expect(cookies.get).toHaveBeenCalledOnce();
      expect(cookies.get).toHaveBeenCalledWith('jwt');
    });

    it('should delete the JWT cookie with the correct options', async () => {
      const { event, cookies } = createEvent();

      await load(event);

      expect(mocks.getCookiePath).toHaveBeenCalledOnce();

      expect(cookies.set).toHaveBeenCalledOnce();
      expect(cookies.set).toHaveBeenCalledWith('jwt', '', {
        path: '/app',
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        maxAge: 0
      });
    });

    it('should delete the JWT cookie even when no JWT exists', async () => {
      const { event, cookies } = createEvent(undefined);

      const result = await load(event);

      expect(cookies.get).toHaveBeenCalledWith('jwt');
      expect(cookies.set).toHaveBeenCalledOnce();
      expect(result).toEqual({});
    });
  });

  describe('Keycloak logout redirect', () => {
    it('should redirect to Keycloak logout when client secret is configured', async () => {
      mocks.env.KEYCLOAK_CLIENT_SECRET = 'test-client-secret';

      const { event, cookies } = createEvent();

      await expect(load(event)).rejects.toMatchObject({
        status: 302,
        location: '/base/login-sso/logout/'
      });

      expect(mocks.withBase).toHaveBeenCalledOnce();
      expect(mocks.withBase).toHaveBeenCalledWith(
        '/login-sso/logout/'
      );

      // Cookie deletion must happen before the redirect.
      expect(cookies.set).toHaveBeenCalledOnce();
    });

    it('should not redirect when client secret is missing', async () => {
      mocks.env.KEYCLOAK_CLIENT_SECRET = undefined;

      const { event } = createEvent();

      const result = await load(event);

      expect(result).toEqual({});
      expect(mocks.withBase).not.toHaveBeenCalled();
    });

    it('should not redirect when client secret is an empty string', async () => {
      mocks.env.KEYCLOAK_CLIENT_SECRET = '';

      const { event } = createEvent();

      const result = await load(event);

      expect(result).toEqual({});
      expect(mocks.withBase).not.toHaveBeenCalled();
    });
  });
});
