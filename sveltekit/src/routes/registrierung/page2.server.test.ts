
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Keep mocks accessible to vi.mock(), which is hoisted by Vitest.
const mocks = vi.hoisted(() => ({
  env: {
    KEYCLOAK_CLIENT_SECRET: undefined as string | undefined
  },
  checkLogin: vi.fn(),
  withBase: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({
  env: mocks.env
}));

vi.mock('$lib/server/jwt', () => ({
  checkLogin: mocks.checkLogin
}));

vi.mock('$lib/server/subfolder', () => ({
  withBase: mocks.withBase
}));

// Import after defining the mocks.
import { load } from './+page.server';

describe('registrierung page server load', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    // Default environment configuration.
    mocks.env.KEYCLOAK_CLIENT_SECRET = undefined;

    // Mock the base path handling.
    mocks.withBase.mockReturnValue('/app/login-sso');
  });

  it('redirects to SSO login when Keycloak client secret is configured', async () => {
    // Arrange
    mocks.env.KEYCLOAK_CLIENT_SECRET = 'test-client-secret';

    const cookies = {} as Parameters<typeof load>[0]['cookies'];

    // Act & Assert
    await expect(
      load({ cookies } as Parameters<typeof load>[0])
    ).rejects.toMatchObject({
      status: 302,
      location: '/app/login-sso'
    });

    // Verify that the redirect URL is generated using withBase().
    expect(mocks.withBase).toHaveBeenCalledOnce();
    expect(mocks.withBase).toHaveBeenCalledWith('/login-sso');

    // Login checking must not happen when SSO is enabled.
    expect(mocks.checkLogin).not.toHaveBeenCalled();
  });

  it('returns the authenticated user when Keycloak client secret is not configured', async () => {
    // Arrange
    const cookies = {} as Parameters<typeof load>[0]['cookies'];
    const user = {
      id: '123',
      username: 'test-user'
    };

    mocks.checkLogin.mockReturnValue(user);

    // Act
    const result = await load({
      cookies
    } as Parameters<typeof load>[0]);

    // Assert
    expect(result).toEqual({
      user
    });

    expect(mocks.checkLogin).toHaveBeenCalledOnce();
    expect(mocks.checkLogin).toHaveBeenCalledWith(cookies);

    // No redirect should happen when SSO is disabled.
    expect(mocks.withBase).not.toHaveBeenCalled();
  });

  it('does not redirect when Keycloak client secret is an empty string', async () => {
    // Arrange
    mocks.env.KEYCLOAK_CLIENT_SECRET = '';

    const cookies = {} as Parameters<typeof load>[0]['cookies'];
    const user = {
      id: '456',
      username: 'another-user'
    };

    mocks.checkLogin.mockReturnValue(user);

    // Act
    const result = await load({
      cookies
    } as Parameters<typeof load>[0]);

    // Assert
    expect(result).toEqual({
      user
    });

    expect(mocks.checkLogin).toHaveBeenCalledWith(cookies);
    expect(mocks.withBase).not.toHaveBeenCalled();
  });
});
