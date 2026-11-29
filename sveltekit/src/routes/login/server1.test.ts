import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  login: vi.fn()
}));

vi.mock('$lib/server/pw', () => ({
  login: mocks.login
}));

import { POST } from './+server';

function requestBody(body: unknown) {
  return {
    request: {
      json: vi.fn().mockResolvedValue(body)
    }
  } as Parameters<typeof POST>[0];
}

async function post(body: unknown): Promise<Response> {
  return POST(requestBody(body));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.login.mockResolvedValue(
    new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  );
});

describe('POST login', () => {
  it('logs in with a valid email and password', async () => {
    const response = await post({
      action: 'login',
      formData: { email: 'user@example.test', password: 'secret' }
    });

    expect(mocks.login).toHaveBeenCalledOnce();
    expect(mocks.login).toHaveBeenCalledWith('user@example.test', 'secret');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
  });

  it.each([
    {},
    { action: 'register', formData: { email: 'user@example.test', password: 'secret' } },
    { action: 'login', formData: { email: '', password: 'secret' } },
    { action: 'login', formData: { email: 'user@example.test', password: '' } },
    { action: 'login', formData: { email: 'user@example.test' } }
  ])('rejects invalid login payloads', async (body) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Ungültige Anfrage.'
    });
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('returns the response produced by the login service', async () => {
    mocks.login.mockResolvedValue(
      new Response(JSON.stringify({ success: false, error: 'gesperrt' }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      })
    );

    const response = await post({
      action: 'login',
      formData: { email: 'blocked@example.test', password: 'secret' }
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'gesperrt'
    });
  });

  it('returns a generic 500 response for malformed JSON', async () => {
    const event = {
      request: { json: vi.fn().mockRejectedValue(new SyntaxError('Unexpected token')) }
    } as Parameters<typeof POST>[0];

    const response = await POST(event);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Unexpected token'
    });
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('uses a generic fallback for non-Error failures', async () => {
    mocks.login.mockRejectedValue('database unavailable');

    const response = await post({
      action: 'login',
      formData: { email: 'user@example.test', password: 'secret' }
    });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Ein Fehler ist aufgetreten.'
    });
  });
});
