
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './+server';
import { register } from '$lib/server/pw.js';

// Mock dependencies so the tests never access the database or
// execute real password hashing/registration logic.
vi.mock('$lib/server/db', () => ({
  prisma: {},
}));

vi.mock('$lib/server/dbUtils.js', () => ({
  newUserUUID: vi.fn(),
}));

vi.mock('$lib/server/pw.js', () => ({
  hashPassword: vi.fn(),
  register: vi.fn(),
  comparePassword: vi.fn(),
}));

describe('POST /registrierung', () => {
  const validFormData = {
    email: 'test@example.com',
    password: 'SecurePassword123!',
  };

  function createEvent(body: unknown) {
    return {
      request: new Request('http://localhost/registrierung', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
      params: {},
    } as any;
  }

  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('when action is create', () => {
    it('calls register with the email and password', async () => {
      const expectedResponse = new Response(
        JSON.stringify({
          success: true,
          user: {
            id: 'user-123',
            email: validFormData.email,
          },
        }),
        {
          status: 201,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      vi.mocked(register).mockResolvedValue(
        expectedResponse as Awaited<ReturnType<typeof register>>,
      );

      const response = await POST(
        createEvent({
          action: 'create',
          formData: validFormData,
        }),
      );

      expect(register).toHaveBeenCalledOnce();

      expect(register).toHaveBeenCalledWith(
        validFormData.email,
        validFormData.password,
      );

      expect(response).toBe(expectedResponse);
    });

    it('returns the response provided by register', async () => {
      const expectedResponse = new Response(
        JSON.stringify({ success: true }),
        { status: 201 },
      );

      vi.mocked(register).mockResolvedValue(
        expectedResponse as Awaited<ReturnType<typeof register>>,
      );

      const response = await POST(
        createEvent({
          action: 'create',
          formData: validFormData,
        }),
      );

      expect(response).toBe(expectedResponse);
    });

    it('returns a 500 response if register throws synchronously', async () => {
      vi.mocked(register).mockImplementation(() => {
        throw new Error('Registration failed');
      });

      const response = await POST(
        createEvent({
          action: 'create',
          formData: validFormData,
        }),
      );

      expect(response).toBeInstanceOf(Response);
      expect(response?.status).toBe(500);

      const body = await response?.json();

      expect(body).toEqual({
        success: false,
        error: 'Registration failed',
      });
    });

    it('currently allows asynchronous register rejections to escape the catch block', async () => {
      vi.mocked(register).mockRejectedValue(
        new Error('Database connection failed'),
      );

      await expect(
        POST(
          createEvent({
            action: 'create',
            formData: validFormData,
          }),
        ),
      ).rejects.toThrow('Database connection failed');
    });
  });

  describe('when action is not create', () => {
    it('does not call register and currently returns undefined', async () => {
      const response = await POST(
        createEvent({
          action: 'login',
          formData: validFormData,
        }),
      );

      expect(register).not.toHaveBeenCalled();
      expect(response).toBeUndefined();
    });
  });

  describe('error handling', () => {
    it('returns a 500 response when the request contains invalid JSON', async () => {
      const event = {
        request: new Request('http://localhost/registrierung', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: '{ invalid json',
        }),
        params: {},
      } as any;

      const response = await POST(event);

      expect(response).toBeInstanceOf(Response);
      expect(response?.status).toBe(500);

      const body = await response?.json();

      expect(body.success).toBe(false);
      expect(body.error).toBeTruthy();

      expect(register).not.toHaveBeenCalled();
    });

    it('returns the error message when an Error is thrown', async () => {
      const event = {
        request: {
          json: vi.fn().mockRejectedValue(
            new Error('Request parsing failed'),
          ),
        },
        params: {},
      } as any;

      const response = await POST(event);

      expect(response?.status).toBe(500);
      await expect(response?.json()).resolves.toEqual({
        success: false,
        error: 'Request parsing failed',
      });
    });

    it('converts non-Error exceptions into strings', async () => {
      const event = {
        request: {
          json: vi.fn().mockRejectedValue('Unexpected failure'),
        },
        params: {},
      } as any;

      const response = await POST(event);

      expect(response?.status).toBe(500);

      await expect(response?.json()).resolves.toEqual({
        success: false,
        error: 'Unexpected failure',
      });
    });
  });
});
