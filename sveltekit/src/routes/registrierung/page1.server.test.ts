import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: { KEYCLOAK_CLIENT_SECRET: '' as string | undefined },
  checkLogin: vi.fn(),
  withBase: vi.fn((path: string) => path)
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

vi.mock('@sveltejs/kit', () => ({
  redirect: vi.fn((status: number, location: string) => {
    const error = new Error(`Redirect to ${location}`) as Error & {
      status: number;
      location: string;
    };
    error.status = status;
    error.location = location;
    throw error;
  })
}));

import { load } from './+page.server';

const event = (cookies: object) => ({ cookies }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.env.KEYCLOAK_CLIENT_SECRET = '';
  mocks.checkLogin.mockReset();
  mocks.withBase.mockImplementation((path: string) => path);
});

describe('registration page load', () => {
  it('redirects to SSO login when Keycloak is configured', async () => {
    mocks.env.KEYCLOAK_CLIENT_SECRET = 'secret';
    mocks.withBase.mockReturnValue('/base/login-sso');

    await expect(load(event({}))).rejects.toMatchObject({
      status: 302,
      location: '/base/login-sso'
    });

    expect(mocks.withBase).toHaveBeenCalledWith('/login-sso');
    expect(mocks.checkLogin).not.toHaveBeenCalled();
  });

  it('returns the logged-in user when Keycloak is not configured', async () => {
    const cookies = { get: vi.fn() };
    const user = { id: 'user-1', email: 'user@example.test', isAdmin: 0 };
    mocks.checkLogin.mockReturnValue(user);

    await expect(load(event(cookies))).resolves.toEqual({ user });

    expect(mocks.checkLogin).toHaveBeenCalledOnce();
    expect(mocks.checkLogin).toHaveBeenCalledWith(cookies);
  });

  it('returns a null user for an unauthenticated request', async () => {
    const cookies = { get: vi.fn() };
    mocks.checkLogin.mockReturnValue(null);

    await expect(load(event(cookies))).resolves.toEqual({ user: null });

    expect(mocks.checkLogin).toHaveBeenCalledWith(cookies);
  });

  it('does not intercept login checks when Keycloak is disabled', async () => {
    mocks.env.KEYCLOAK_CLIENT_SECRET = undefined;
    const cookies = { get: vi.fn() };
    mocks.checkLogin.mockReturnValue({ id: 'user-2' });

    await load(event(cookies));

    expect(mocks.withBase).not.toHaveBeenCalled();
  });

  it('propagates login-check failures', async () => {
    const cookies = { get: vi.fn() };
    mocks.checkLogin.mockImplementation(() => {
      throw new Error('login check failed');
    });

    await expect(load(event(cookies))).rejects.toThrow('login check failed');
  });
});
