import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn()
    }
  }
}));

vi.mock('$lib/server/pw', () => ({
  register: mocks.register,
  hashPassword: mocks.hashPassword,
  comparePassword: mocks.comparePassword
}));

vi.mock('$lib/server/db', () => ({
  prisma: mocks.prisma
}));

vi.mock('$lib/server/dbUtils.js', () => ({
  newUserUUID: vi.fn()
}));

import { POST } from './+server';

function requestBody(body: unknown) {
  return {
    request: {
      json: vi.fn().mockResolvedValue(body)
    },
    params: {}
  } as Parameters<typeof POST>[0];
}

async function post(body: unknown): Promise<Response | undefined> {
  return POST(requestBody(body));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.register.mockResolvedValue(
    new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    })
  );
});

describe('POST registration', () => {
  it('creates a user with the submitted email and password', async () => {
    const response = await post({
      action: 'create',
      formData: { email: 'new@example.test', password: 'secret' }
    });

    expect(mocks.register).toHaveBeenCalledOnce();
    expect(mocks.register).toHaveBeenCalledWith('new@example.test', 'secret');
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({ success: true });
  });

  it('returns the response produced by the registration service', async () => {
    mocks.register.mockResolvedValue(
      new Response(JSON.stringify({ success: false, error: 'Ungültige E-Mail-Adresse.' }), {
        status: 400,
        headers: { 'content-type': 'application/json' }
      })
    );

    const response = await post({
      action: 'create',
      formData: { email: 'invalid', password: 'secret' }
    });

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toEqual({
      success: false,
      error: 'Ungültige E-Mail-Adresse.'
    });
  });

  it('does not register for an unsupported action', async () => {
    const response = await post({
      action: 'login',
      formData: { email: 'new@example.test', password: 'secret' }
    });

    expect(response).toBeUndefined();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it('returns a 500 response when formData is missing', async () => {
    const response = await post({ action: 'create' });

    expect(response?.status).toBe(500);
    await expect(response?.json()).resolves.toEqual({
      success: false,
      error: "Cannot read properties of undefined (reading 'email')"
    });
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it('returns a 500 response for malformed JSON', async () => {
    const event = {
      request: { json: vi.fn().mockRejectedValue(new SyntaxError('Unexpected token')) },
      params: {}
    } as Parameters<typeof POST>[0];

    const response = await POST(event);

    expect(response).toBeDefined();
    if (!response) throw new Error('Expected a registration response');

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Unexpected token'
    });
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it('propagates registration Error rejections', async () => {
    mocks.register.mockRejectedValue(new Error('database unavailable'));

    await expect(
      post({
        action: 'create',
        formData: { email: 'new@example.test', password: 'secret' }
      })
    ).rejects.toThrow('database unavailable');
  });

  it('propagates non-Error registration rejections', async () => {
    mocks.register.mockRejectedValue('unexpected failure');

    await expect(
      post({
        action: 'create',
        formData: { email: 'new@example.test', password: 'secret' }
      })
    ).rejects.toBe('unexpected failure');
  });
});
