import { afterEach, describe, expect, it } from 'vitest';
import { noteServerOrigin, serverOrigin } from './index';

describe('serverOrigin', () => {
  afterEach(() => {
    globalThis.jobhuntServerOrigin = undefined;
  });

  it('is the address of the request, else the last one a request reached, else the port of the server', () => {
    expect(serverOrigin()).toBe(`http://localhost:${process.env.PORT ?? 4321}`);
    noteServerOrigin('http://localhost:4322');
    expect(serverOrigin()).toBe('http://localhost:4322');
    expect(serverOrigin('http://127.0.0.1:4323')).toBe('http://127.0.0.1:4323');
  });
});
