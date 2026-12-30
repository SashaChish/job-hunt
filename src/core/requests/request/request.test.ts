import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { getJson, isSuccessful, postForData, postJson, readMessage } from './index';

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

const savedSchema = z.object({ key: z.string() });

const saveKey = () =>
  postForData({
    route: '/api/status',
    body: { key: 'a' },
    schema: savedSchema,
    refusedStatuses: [400, 409],
    failedMessage: 'Not saved.',
    unreadableMessage: 'Saved, but unreadable.',
  });

describe('postForData', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves the answer read through the schema', async () => {
    stubFetch(async () => Response.json({ key: 'a', extra: true }));

    await expect(saveKey()).resolves.toEqual({ key: 'a' });
  });

  it('throws the message of a refusal, or the failed message when it has none', async () => {
    stubFetch(async () => Response.json({ message: 'Changed in another tab.' }, { status: 409 }));
    await expect(saveKey()).rejects.toThrow('Changed in another tab.');

    stubFetch(async () => new Response(null, { status: 400 }));
    await expect(saveKey()).rejects.toThrow('Not saved.');
  });

  it('throws the failed message for a status it does not refuse, whatever the body says', async () => {
    stubFetch(async () => Response.json({ message: 'Internal detail.' }, { status: 500 }));

    await expect(saveKey()).rejects.toThrow('Not saved.');
  });

  it('throws the unreadable message for an answer outside the schema', async () => {
    stubFetch(async () => Response.json({ name: 'a' }));

    await expect(saveKey()).rejects.toThrow('Saved, but unreadable.');
  });
});
