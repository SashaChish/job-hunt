import { describe, expect, it } from 'vitest';
import { DATABASE_UNREACHABLE_MESSAGE } from '@/server/db/database';
import { onRequest } from './middleware';

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

const page = {
  request: new Request('http://localhost/', {
    headers: { accept: 'text/html,application/xhtml+xml' },
  }),
};
const call = {
  request: new Request('http://localhost/api/status', {
    headers: { accept: 'application/json, text/plain, */*' },
  }),
};

/** The answer of a page that is still being rendered: its body fails when it is read, as it does when a screen fails. */
const pageFailingWith = (error: Error): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('<!doctype html><title>Inbox</title>'));
        controller.error(error);
      },
    }),
    { headers: HTML_HEADERS },
  );

const refused = (): Error =>
  Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' });

describe('onRequest', () => {
  it('refuses a request addressed to a name that is not this machine, and passes on one that is', async () => {
    const rebound = {
      request: new Request('http://localhost/api/status', {
        headers: { host: 'rebind.example.com:4321' },
      }),
    };
    const local = {
      request: new Request('http://localhost/api/status', { headers: { host: '[::1]:4321' } }),
    };
    const answer = new Response('{}', { headers: JSON_HEADERS });

    expect((await onRequest(rebound, async () => answer)).status).toBe(403);
    expect(await onRequest(local, async () => answer)).toBe(answer);
  });

  it('lets an answer that is not a page through untouched', async () => {
    const answer = new Response(JSON.stringify({ message: 'stored' }), { headers: JSON_HEADERS });

    expect(await onRequest(call, async () => answer)).toBe(answer);
  });

  it('passes a page on with its text, its status and its headers', async () => {
    const answer = new Response('<!doctype html><title>Not found</title>', {
      status: 404,
      headers: HTML_HEADERS,
    });

    const response = await onRequest(page, async () => answer);

    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(await response.text()).toBe('<!doctype html><title>Not found</title>');
  });

  it('answers a page that fails while it is rendered with the sentence that names the command that starts the database', async () => {
    const response = await onRequest(page, async () => pageFailingWith(refused()));

    expect(response.status).toBe(503);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(await response.text()).toContain(DATABASE_UNREACHABLE_MESSAGE);
  });

  it('answers a call from the dashboard that cannot reach the database with the same sentence as JSON', async () => {
    const response = await onRequest(call, () => Promise.reject(refused()));

    expect(response.status).toBe(503);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(await response.json()).toEqual({ message: DATABASE_UNREACHABLE_MESSAGE });
  });

  it('leaves an error that is not about the database to Astro', async () => {
    const failure = new Error('a role has no identity');

    await expect(
      onRequest(page, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
    await expect(onRequest(page, async () => pageFailingWith(failure))).rejects.toBe(failure);
  });
});
