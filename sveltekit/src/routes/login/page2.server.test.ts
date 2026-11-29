
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { load } from './+page.server';
import { checkLogin } from '$lib/server/jwt';
import { withBase } from '$lib/server/subfolder';

// Keep the mocked environment mutable between tests.
const { mockEnv } = vi.hoisted(() => ({
  mockEnv: {
    KEYCLOAK_CLIENT_SECRET: undefined as string | undefined
  }
}));

// Mock dependencies.
vi.mock('$env/dynamic/private', () => ({
  env: mockEnv
}));

vi.mock('$lib/server/jwt', () => ({
  checkLogin: vi.fn()
}));

vi.mock('$lib/server/subfolder', () => ({
  withBase: vi.fn()
}));

type LoadEvent = Parameters<typeof load>[0];

describe('Login page server load function', () => {
  const cookies = {} as LoadEvent['cookies'];

  const event = {
    cookies
  } as LoadEvent;

  beforeEach(() => {
    vi.clearAllMocks();

    // Default configuration: SSO disabled.
    mockEnv.KEYCLOAK_CLIENT_SECRET = undefined;

    // Mock application base path.
    vi.mocked(withBase).mockReturnValue('/app/login-sso');
  });

  describe('when Keycloak SSO is enabled', () => {
    it('should redirect to the SSO login page with status 302', async () => {
      mockEnv.KEYCLOAK_CLIENT_SECRET = 'test-client-secret';

      await expect(load(event)).rejects.toMatchObject({
        status: 302,
        location: '/app/login-sso'
      });
    });

    it('should call withBase with the SSO login path', async () => {
      mockEnv.KEYCLOAK_CLIENT_SECRET = 'test-client-secret';

      await expect(load(event)).rejects.toBeDefined();

      expect(withBase).toHaveBeenCalledOnce();
      expect(withBase).toHaveBeenCalledWith('/login-sso');
    });

    it('should not call checkLogin', async () => {
      mockEnv.KEYCLOAK_CLIENT_SECRET = 'test-client-secret';

      await expect(load(event)).rejects.toBeDefined();

      expect(checkLogin).not.toHaveBeenCalled();
    });
  });

  describe('when Keycloak SSO is disabled', () => {
    it('should call checkLogin with the request cookies', async () => {
      const user = { id: 'user-123' };

      vi.mocked(checkLogin).mockReturnValue(
        user as ReturnType<typeof checkLogin>
      );

      await load(event);

      expect(checkLogin).toHaveBeenCalledOnce();
      expect(checkLogin).toHaveBeenCalledWith(cookies);
    });

    it('should return the authenticated user', async () => {
      const user = { id: 'user-123' };

      vi.mocked(checkLogin).mockReturnValue(
        user as ReturnType<typeof checkLogin>
      );

      const result = await load(event);

      expect(result).toEqual({ user });
    });

    it('should not call withBase', async () => {
      vi.mocked(checkLogin).mockReturnValue(null);

      await load(event);

      expect(withBase).not.toHaveBeenCalled();
    });
  });

  describe('when checkLogin fails', () => {
    it('should propagate the error', async () => {
      const error = new Error('Login validation failed');

      vi.mocked(checkLogin).mockImplementation(() => {
        throw error;
      });

      await expect(load(event)).rejects.toBe(error);
    });
  });
});
