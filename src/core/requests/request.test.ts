import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson, isSuccessful, postJson, readMessage } from './request';

const stubFetch = (implementation: typeof fetch) => {
  const stub = vi.fn(implementation);
  vi.stubGlobal('fetch', stub);
  return stub;
};

describe('request', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves a refused request with its status and message', async () => {
    stubFetch(async () => Response.json({ message: 'Already saved.' }, { status: 409 }));

    const answer = await postJson('/api/status', { key: 'a' });

    expect(answer.status).toBe(409);
    expect(isSuccessful(answer)).toBe(false);
    expect(readMessage(answer)).toBe('Already saved.');
  });

  it('sends the body as JSON', async () => {
    const stub = stubFetch(async () => Response.json({}));

    await postJson('/api/status', { key: 'a' });

    expect(stub).toHaveBeenCalledWith('/api/status', {
      method: 'POST',
      body: '{"key":"a"}',
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('gives undefined data for a body that is not JSON', async () => {
    stubFetch(async () => new Response('<html>Bad gateway</html>', { status: 502 }));

    const answer = await getJson('/api/run-status');

    expect(answer).toEqual({ status: 502, data: undefined });
    expect(readMessage(answer)).toBeNull();
  });

  it('throws the given message when the server cannot be reached', async () => {
    stubFetch(async () => {
      throw new TypeError('fetch failed');
    });

    await expect(postJson('/api/run', {}, 'The run could not start.')).rejects.toThrow(
      'The run could not start.',
    );
    await expect(getJson('/api/run-status')).rejects.toThrow(
      'The dashboard could not reach its server.',
    );
  });
});
