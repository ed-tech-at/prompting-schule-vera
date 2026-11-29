
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

// Create a mock that can be accessed by both the test and vi.mock().
const { loginMock } = vi.hoisted(() => ({
  loginMock: vi.fn()
}));

vi.mock('$lib/server/pw', () => ({
  login: loginMock
}));

import { POST } from './+server';

const validPayload = {
  action: 'login',
  formData: {
    email: 'test@example.com',
    password: 'secure-password'
  }
};

// Create a realistic SvelteKit request event.
function createEvent(body: unknown): RequestEvent {
  const request = new Request('http://localhost/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  return { request } as unknown as RequestEvent;
}

// Create an event containing raw request data.
function createEventWithRawBody(body: string): RequestEvent {
  const request = new Request('http://localhost/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body
  });

  return { request } as unknown as RequestEvent;
}

describe('POST /login', () => {
  beforeEach(() => {
    loginMock.mockReset();
  });

  describe('Request validation', () => {
    it.each([
      {
        description: 'invalid action',
        payload: {
          action: 'register',
          formData: {
            email: 'test@example.com',
            password: 'secure-password'
          }
        }
      },
      {
        description: 'missing email',
        payload: {
          action: 'login',
          formData: {
            password: 'secure-password'
          }
        }
      },
      {
        description: 'missing password',
        payload: {
          action: 'login',
          formData: {
            email: 'test@example.com'
          }
        }
      },
      {
        description: 'missing formData',
        payload: {
          action: 'login'
        }
      },
      {
        description: 'null formData',
        payload: {
          action: 'login',
          formData: null
        }
      }
    ])('returns 400 when the request has $description', async ({ payload }) => {
      const response = await POST(createEvent(payload));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        success: false,
        error: 'Ungültige Anfrage.'
      });

      expect(loginMock).not.toHaveBeenCalled();
    });
  });

  describe('Successful login', () => {
    it('calls login with the supplied email and password', async () => {
      const expectedResponse = new Response(
        JSON.stringify({ success: true }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      loginMock.mockResolvedValue(expectedResponse);

      const response = await POST(createEvent(validPayload));

      expect(loginMock).toHaveBeenCalledOnce();
      expect(loginMock).toHaveBeenCalledWith(
        'test@example.com',
        'secure-password'
      );

      // The endpoint should return the login response unchanged.
      expect(response).toBe(expectedResponse);
    });
  });

  describe('Error handling', () => {
    it('returns 500 with the error message when login throws an Error', async () => {
      loginMock.mockRejectedValue(new Error('Database connection failed'));

      const response = await POST(createEvent(validPayload));

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        success: false,
        error: 'Database connection failed'
      });
    });

    it('returns a fallback message when login throws a non-Error value', async () => {
      loginMock.mockRejectedValue('Unexpected failure');

      const response = await POST(createEvent(validPayload));

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        success: false,
        error: 'Ein Fehler ist aufgetreten.'
      });
    });

    it('returns 500 when the request body contains invalid JSON', async () => {
      const response = await POST(createEventWithRawBody('invalid-json'));

      const body = await response.json();

      expect(response.status).toBe(500);
      expect(body.success).toBe(false);
      expect(body.error).toEqual(expect.any(String));
    });
  });
});
