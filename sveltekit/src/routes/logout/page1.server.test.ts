import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: { KEYCLOAK_CLIENT_SECRET: '' as string | undefined },
  getCookiePath: vi.fn(() => '/'),
  withBase: vi.fn((path: string) => path)
}));

vi.mock('$env/dynamic/private', () => ({
  env: mocks.env
}));

vi.mock('$lib/server/subfolder', () => ({
  getCookiePath: mocks.getCookiePath,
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

const event = (cookies: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> }) =>
  ({ cookies, url: new URL('http://localhost/logout') }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.env.KEYCLOAK_CLIENT_SECRET = '';
  mocks.getCookiePath.mockReturnValue('/');
  mocks.withBase.mockImplementation((path: string) => path);
});

describe('logout page load', () => {
  it('clears the JWT cookie and returns an empty object', async () => {
    const cookies = {
      get: vi.fn().mockReturnValue('jwt-token'),
      set: vi.fn()
    };

    await expect(load(event(cookies))).resolves.toEqual({});

    expect(cookies.get).toHaveBeenCalledWith('jwt');
    expect(mocks.getCookiePath).toHaveBeenCalledOnce();
    expect(cookies.set).toHaveBeenCalledOnce();
    expect(cookies.set).toHaveBeenCalledWith('jwt', '', {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 0
    });
  });

  it('uses the subfolder cookie path when clearing the JWT', async () => {
    mocks.getCookiePath.mockReturnValue('/prompting-schule');
    const cookies = {
      get: vi.fn().mockReturnValue(undefined),
      set: vi.fn()
    };

    await load(event(cookies));

    expect(cookies.set).toHaveBeenCalledWith('jwt', '',
      expect.objectContaining({ path: '/prompting-schule', maxAge: 0 }));
  });

  it('redirects to the SSO logout route when Keycloak is configured', async () => {
    mocks.env.KEYCLOAK_CLIENT_SECRET = 'secret';
    mocks.withBase.mockReturnValue('/prompting-schule/login-sso/logout/');
    const cookies = {
      get: vi.fn().mockReturnValue('jwt-token'),
      set: vi.fn()
    };

    await expect(load(event(cookies))).rejects.toMatchObject({
      status: 302,
      location: '/prompting-schule/login-sso/logout/'
    });

    expect(mocks.withBase).toHaveBeenCalledWith('/login-sso/logout/');
    expect(cookies.set).toHaveBeenCalledOnce();
  });

  it('does not redirect when Keycloak is not configured', async () => {
    mocks.env.KEYCLOAK_CLIENT_SECRET = undefined;
    const cookies = {
      get: vi.fn(),
      set: vi.fn()
    };

    await expect(load(event(cookies))).resolves.toEqual({});

    expect(mocks.withBase).not.toHaveBeenCalled();
  });
});
