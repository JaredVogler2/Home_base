import { expect, test, type Page } from '@playwright/test';
import type { Snapshot } from '../shared/model';
import { enter, openWall, press, resetDemo } from './support/demo';

/**
 * The wall with nobody standing by. It hangs in a kitchen for weeks: one surprising thing from the server, one
 * request that is never answered, or two minutes of brushing teeth must not leave it blank, stuck, or gone home
 * in the middle of what a child is doing.
 *
 * The page's clock is moved on by the tests, so minutes pass in moments.
 */

/** Let the server answer, and change what the wall is told. */
async function tell(page: Page, change: (snapshot: Snapshot) => void): Promise<void> {
  await page.route('**/api/sync**', async (route) => {
    const reply = await route.fetch();
    if (reply.status() !== 200) return route.fulfill({ response: reply });
    const body = (await reply.json()) as Snapshot | { snapshot: Snapshot };
    change('snapshot' in body ? body.snapshot : body);
    return route.fulfill({ response: reply, json: body });
  });
}

test.describe('the wall, left to itself', { tag: '@w1080' }, () => {
  test.beforeEach(async ({ context }) => {
    await resetDemo();
    await enter(context, 'wall');
  });

  test('draws around a picture it has never heard of', async ({ page }) => {
    await tell(page, (snapshot) => {
      snapshot.calendar = [
        { date: snapshot.today, labels: ['moon-landing', 'library'], version: 1 } as never,
      ];
      for (const occurrence of snapshot.occurrences) occurrence.picture = 'juggling' as never;
      for (const run of snapshot.routines) for (const step of run.steps) step.picture = 'juggling' as never;
      for (const reward of snapshot.rewards) reward.picture = 'rocket' as never;
    });
    await openWall(page, '16:30');
    await press(page.getByTestId('face-June'));
    for (const room of ['calendar', 'quest', 'routines', 'bank']) {
      await press(page.getByTestId(`room-${room}`));
      await expect(page.getByTestId(`scene-${room}`)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(`scene-${room}`)).toHaveCount(0);
    }
  });

  test('closes one room it cannot draw, says so, and keeps the rest of the house', async ({ page }) => {
    await tell(page, (snapshot) => {
      snapshot.rewards = 'not a list at all' as never;
    });
    await openWall(page, '16:30');
    await press(page.getByTestId('face-June'));
    await press(page.getByTestId('room-bank'));
    await expect(page.getByText('That room is having a rest')).toBeVisible();
    await expect(page.getByTestId('scene-bank')).toHaveCount(0);
    await press(page.getByTestId('room-pantry'));
    await expect(page.getByTestId('scene-pantry')).toBeVisible();
  });

  test('a page it cannot draw at all says so, and starts again by itself', async ({ page }) => {
    await page.clock.install();
    let mended = false;
    await tell(page, (snapshot) => {
      if (!mended) snapshot.household.settings = null as never;
    });
    await page.goto('/wall');
    await expect(page.getByTestId('resting')).toBeVisible();
    mended = true;
    // The first time it starts from what it kept, which is the very thing it cannot draw. The second time it
    // lets go of that and asks afresh.
    await page.clock.runFor(4_000);
    await expect(page.getByTestId('resting')).toBeVisible();
    await expect
      .poll(() =>
        page
          .evaluate(() => window.sessionStorage.getItem('homebase.falls'))
          // Asked at the very moment it is starting again, the page has no answer. It is asked once more.
          .catch(() => null),
      )
      .toBe('2');
    await page.clock.runFor(16_000);
    await expect(page.getByTestId('scene-home'), 'without anybody touching it').toBeVisible({
      timeout: 15_000,
    });
  });

  test('a request that is never answered is given up, and the next one goes', async ({ page }) => {
    await page.clock.install();
    await openWall(page, '16:30');
    let asked = 0;
    let dead = true;
    await page.route('**/api/sync**', async (route) => {
      asked += 1;
      // Left hanging: a connection that died without saying so. It stays dead until the test has seen what it came
      // to see, so that a slow machine cannot have the wall back in touch before anybody has looked.
      if (!dead) await route.continue();
    });
    await page.clock.runFor(5_000);
    await expect.poll(() => asked).toBe(1);
    // Twenty seconds until it is given up, and a moment before the next one goes.
    await page.clock.runFor(23_000);
    await expect.poll(() => asked, 'the next one goes').toBeGreaterThan(1);
    await expect(page.getByTestId('status')).toHaveAttribute('data-state', 'offline');
    dead = false;
    await page.clock.runFor(26_000);
    await expect(page.getByTestId('status'), 'back in touch').toHaveCount(0);
  });

  test('a running timer keeps its room open until it is full; then the wall goes home as ever', async ({
    page,
  }) => {
    await page.clock.install();
    await openWall(page, '07:15');
    await press(page.getByTestId('face-June'));
    await press(page.getByTestId('room-quest'));
    await press(page.locator('[data-testid^="mission-"]', { hasText: /teeth/i }).first());
    const timer = page.getByTestId('mission-timer');
    await press(timer);
    await page.clock.runFor(110_000);
    await expect(timer, 'still there, still running').toHaveAttribute('data-state', 'running');
    await page.clock.runFor(15_000);
    await expect(timer).toHaveAttribute('data-state', 'full');
    await page.clock.runFor(60_000);
    await expect(timer, 'and time to say “I did it”').toBeVisible();
    await page.clock.runFor(45_000);
    await expect(page.getByTestId('scene-quest')).toHaveCount(0);
  });
});
