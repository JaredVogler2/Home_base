import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * What the service worker shows when a page is asked for and the network is slow, unwell or gone. The worker's
 * own source is run here, in a make-believe worker.
 */

const source = readFileSync(new URL('../../src/sw/sw.template.js', import.meta.url), 'utf8')
  .replace('__VERSION__', 'test')
  .replace('__SHELL__', '["/index.html"]');

interface Asked {
  method: string;
  url: string;
  mode: string;
}

function worker(network: () => Promise<Response>, kept: 'shell' | 'nothing' = 'shell') {
  const listeners: Record<string, (event: unknown) => void> = {};
  const shell = kept === 'shell' ? new Response('the kept shell') : undefined;
  const cache = {
    match: () => Promise.resolve(shell),
    put: () => undefined,
    addAll: () => Promise.resolve(),
  };
  runInNewContext(source, {
    self: {
      location: { origin: 'https://homebase.example' },
      addEventListener: (type: string, listener: (event: unknown) => void) => (listeners[type] = listener),
    },
    caches: { open: () => Promise.resolve(cache) },
    fetch: network,
    URL,
    Response,
    setTimeout,
    clearTimeout,
  });
  return (request: Partial<Asked>): Promise<Response> | null => {
    let answer: Promise<Response> | null = null;
    listeners.fetch?.({
      request: { method: 'GET', mode: 'navigate', url: 'https://homebase.example/wall', ...request },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer;
  };
}

describe('the service worker, asked for a page', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('shows the network’s page when there is one', async () => {
    const ask = worker(() => Promise.resolve(new Response('the newest')));
    expect(await (await ask({}))?.text()).toBe('the newest');
  });

  it('shows the kept shell with no signal, and when the server says it is unwell', async () => {
    const gone = worker(() => Promise.reject(new TypeError('no signal')));
    expect(await (await gone({}))?.text()).toBe('the kept shell');
    const unwell = worker(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));
    expect(await (await unwell({}))?.text()).toBe('the kept shell');
  });

  it('does not hide an answer that is not a failure of the server’s', async () => {
    const ask = worker(() => Promise.resolve(new Response('Not here', { status: 404 })));
    expect((await ask({}))?.status).toBe(404);
  });

  it('stops waiting for a network that says nothing', async () => {
    const ask = worker(() => new Promise<Response>(() => undefined));
    const answer = ask({});
    await vi.advanceTimersByTimeAsync(6_001);
    expect(await (await answer)?.text()).toBe('the kept shell');
  });

  it('passes the server’s own words on when nothing has been kept', async () => {
    const ask = worker(() => Promise.resolve(new Response('Bad gateway', { status: 502 })), 'nothing');
    expect(await (await ask({}))?.text()).toBe('Bad gateway');
  });

  it('never answers for the family’s data', () => {
    const ask = worker(() => Promise.resolve(new Response('x')));
    expect(ask({ url: 'https://homebase.example/api/sync', mode: 'cors' })).toBeNull();
  });
});
