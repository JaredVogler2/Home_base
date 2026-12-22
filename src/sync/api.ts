/**
 * Talking to the server. One function, same-origin only, cookies included, JSON both ways — and one kind of
 * error, which always has a sentence fit to show a person.
 *
 * Every request has an end. A connection can die without saying so (the Wi-Fi drops while the display's screen is
 * off), and a browser left to itself may wait on it for minutes or for ever. After `waitMs` the request is given
 * up and counts as "no signal", which every caller already knows how to try again after.
 */

/** Longer than the server lets itself take over an answer (30 seconds: vercel.json). */
const WAIT_MS = 35_000;
/** For what is slow by nature: a whole file going up, or the helper thinking. */
export const LONG_WAIT_MS = 120_000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /**
   * No answer came: no signal, the server is down, or it took too long (`code` is `timeout`, and then it may have
   * been done all the same). It can be tried again.
   */
  get offline(): boolean {
    return this.status === 0;
  }
}

export async function api<T = unknown>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  options: { waitMs?: number } = {},
): Promise<T> {
  const given = new AbortController();
  let gaveUp = false;
  const timer = setTimeout(() => {
    gaveUp = true;
    given.abort();
  }, options.waitMs ?? WAIT_MS);
  let response: Response;
  let text = '';
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: given.signal,
    });
    // The answer's first line can arrive and the rest never follow, so reading it is on the same clock.
    if (response.status !== 204) text = await response.text();
  } catch {
    throw gaveUp
      ? new ApiError(0, 'timeout', 'HOMEBASE’s server is taking too long to answer. Please try again.')
      : new ApiError(0, 'network', 'HOMEBASE cannot reach the server just now.');
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 204) return undefined as T;
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const error = (parsed as { error?: { code?: string; message?: string } } | null)?.error;
    // A page of HTML where JSON was expected means something in between answered (a proxy, a sign-in wall).
    throw new ApiError(
      error ? response.status : response.status >= 500 || !text ? response.status : 0,
      error?.code ?? 'unexpected',
      error?.message ?? 'Something went wrong. Nothing was changed.',
      (error as Record<string, unknown> | undefined) ?? {},
    );
  }
  return parsed as T;
}
