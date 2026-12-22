import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../../src/sync/api';
import { memoryCache } from '../../src/sync/cache';
import { SyncStore } from '../../src/sync/store';

/**
 * Every request has an end. A connection that has died without saying so must not leave a screen "Saving…" until
 * somebody reloads it.
 */

/** A server that never answers, but notices when the browser has given up. */
const silent = (_: unknown, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('given up', 'AbortError')));
  });

describe('a request nobody answers', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is given up after a while, and counts as no signal', async () => {
    vi.stubGlobal('fetch', silent);
    const asked = api('GET', '/anything', undefined, { waitMs: 5_000 }).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5_001);
    const error = await asked;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'timeout', offline: true });
  });

  it('is given up too when the answer begins and never ends', async () => {
    vi.stubGlobal('fetch', (_: unknown, init?: RequestInit) =>
      Promise.resolve({ status: 200, ok: true, text: () => silent(_, init) }),
    );
    const asked = api('GET', '/anything', undefined, { waitMs: 5_000 }).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5_001);
    expect(await asked).toMatchObject({ status: 0, code: 'timeout' });
  });

  it('leaves no clock running behind an answer that came', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{"ok":true}', { status: 200 })));
    expect(await api('GET', '/anything')).toEqual({ ok: true });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not stop the screen asking: it says it is out of touch, and asks again', async () => {
    const answers = [silent, silent, () => Promise.resolve(new Response(null, { status: 204 }))];
    const fetching = vi.fn((input: unknown, init?: RequestInit) =>
      (answers.shift() ?? answers[0] ?? (() => Promise.resolve(new Response(null, { status: 204 }))))(
        input,
        init,
      ),
    );
    vi.stubGlobal('fetch', fetching);
    const store = new SyncStore({ cache: memoryCache() });
    void store.start();
    await vi.advanceTimersByTimeAsync(19_000);
    expect(fetching).toHaveBeenCalledTimes(1);
    expect(store.getState().online).toBe(true);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(store.getState().online, 'says so').toBe(false);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(fetching.mock.calls.length, 'and asks again').toBeGreaterThanOrEqual(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.getState().online).toBe(true);
    store.stop();
  });
});
