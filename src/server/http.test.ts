import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { isLocalHost, messageResponse, parseJsonBody, serverErrorResponse } from './http';

describe('isLocalHost', () => {
  it('accepts the names of this machine on any port', () => {
    expect(isLocalHost('localhost:4321')).toBe(true);
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1:4322')).toBe(true);
    expect(isLocalHost('[::1]:4321')).toBe(true);
    expect(isLocalHost('LOCALHOST:4321')).toBe(true);
  });

  it('refuses another name, one that only starts like a local one, and no name', () => {
    expect(isLocalHost('rebind.example.com:4321')).toBe(false);
    expect(isLocalHost('localhost.example.com')).toBe(false);
    expect(isLocalHost('127.0.0.1.nip.io:4321')).toBe(false);
    expect(isLocalHost('0.0.0.0:4321')).toBe(false);
    expect(isLocalHost('')).toBe(false);
    expect(isLocalHost(null)).toBe(false);
  });
});

const changeSchema = z.object({ key: z.string() });
const MAX_LENGTH = 20;

const postOf = (body: string): Request =>
  new Request('http://localhost:4321/api/status', { method: 'POST', body });

describe('parseJsonBody', () => {
  it('parses a body that fits the schema', async () => {
    const parsed = await parseJsonBody(postOf('{"key":"a"}'), changeSchema, MAX_LENGTH);

    expect(parsed.success && parsed.data).toEqual({ key: 'a' });
  });

  it('refuses a body that is too long, not JSON, or not of the schema', async () => {
    const bodies = [`{"key":"${'a'.repeat(MAX_LENGTH)}"}`, '{"key":', '{"name":"a"}'];

    for (const body of bodies)
      expect((await parseJsonBody(postOf(body), changeSchema, MAX_LENGTH)).success).toBe(false);
  });
});

describe('responses', () => {
  it('sends a message as JSON with its status', async () => {
    const response = messageResponse('This run was closed already.', 409);

    expect(response.status).toBe(409);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toEqual({ message: 'This run was closed already.' });
  });

  it('sends a server error without a body', async () => {
    const response = serverErrorResponse();

    expect(response.status).toBe(500);
    expect(await response.text()).toBe('');
  });
});
