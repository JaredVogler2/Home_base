/**
 * Whether anybody is here, kept in one place.
 *
 * A wall that nobody has touched for a while goes home, brings the photos up, and takes a new version of itself.
 * All of those ask the same question, and all of them would be wrong to act while a child is doing what the wall
 * told them to: two minutes of teeth are two minutes of not touching the screen. So something that is running on
 * a child's behalf can say so, for as long as it runs, and for that long the wall counts them as here. When it is
 * over the wall waits as long as it always does, counted from the end of it.
 */

let lastTouch = Date.now();
const holds = new Set<{ until: number }>();

/** Somebody touched the screen, or pressed a key. */
export function touched(): void {
  lastTouch = Date.now();
}

/** Somebody is here for the next `ms`, touching or not. Returns the way to say it ended sooner. */
export function stayAwake(ms: number): () => void {
  const hold = { until: Date.now() + ms };
  holds.add(hold);
  return () => {
    if (!holds.delete(hold)) return;
    lastTouch = Math.max(lastTouch, Math.min(Date.now(), hold.until));
  };
}

/** How long nobody has been here, in milliseconds. */
export function awayMs(): number {
  const now = Date.now();
  let since = lastTouch;
  for (const hold of holds) {
    if (hold.until > now) return 0;
    since = Math.max(since, hold.until);
  }
  return Math.max(0, now - since);
}
