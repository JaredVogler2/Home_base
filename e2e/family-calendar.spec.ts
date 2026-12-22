import { expect, test, type Page } from '@playwright/test';
import {
  enter,
  newScreen,
  openWall,
  press,
  resetDemo,
  setCalendarApp,
  settle,
  snapshot,
} from './support/demo';

/**
 * The button that opens the display's own calendar. Only Fully Kiosk on the real display can open an app, so what is
 * tested here is everything up to that: a parent sets it, the wall shows it, a tap asks for exactly that app — and
 * a display that opens nothing leaves the house standing and says so.
 */

const APP = 'com.example.calendar/.Main';

/** Every address the page asks to be taken to, whether or not this browser can go there. */
async function askedFor(page: Page): Promise<string[]> {
  const asked: string[] = [];
  const session = await page.context().newCDPSession(page);
  await session.send('Page.enable');
  session.on('Page.frameRequestedNavigation', (event) => asked.push(event.url));
  return asked;
}

test.describe('the family’s own calendar', () => {
  test.beforeEach(async () => {
    await resetDemo();
  });
  test.afterAll(async () => {
    await resetDemo();
  });

  test(
    'a parent sets it on a phone, the wall shows it, and it can be taken away',
    { tag: '@phone' },
    async ({ page, context, browser }) => {
      await enter(context, 'guardian');
      const wall = await newScreen(browser, 'wall');
      await enter(wall, 'wall');
      const house = await wall.newPage();
      await openWall(house);
      await expect(house.getByTestId('say-again')).toBeVisible();
      await expect(house.getByTestId('family-calendar'), 'no button before it is set').toHaveCount(0);

      await page.goto('/parent/more/calendar');
      await page.getByTestId('calendar-button').click();
      const name = page.getByTestId('calendar-app');
      const save = page.getByTestId('calendar-app-save');
      await name.fill('com.example.calendar');
      await expect(page.getByRole('alert')).toHaveText('That is not a whole component name yet.');
      await expect(save).toBeDisabled();
      await name.fill(APP);
      await save.click();
      await expect(page.getByText('Saved. The button is on the wall.')).toBeVisible();
      expect((await snapshot(context)).household.settings.wall.calendarApp).toBe(APP);
      await expect(house.getByTestId('family-calendar')).toBeVisible({ timeout: 20_000 });

      await page.getByTestId('calendar-button').click();
      await expect(name, 'it says which app it is now').toHaveValue(APP);
      await page.getByTestId('calendar-app-remove').click();
      await expect(page.getByTestId('calendar-button-sheet')).toHaveCount(0);
      await expect(page.getByTestId('calendar-button')).toHaveText('Set it up');
      await expect(house.getByTestId('family-calendar')).toHaveCount(0, { timeout: 20_000 });
      await wall.close();
    },
  );

  test(
    'a tap asks for that app; where nothing opens, the house stays and says so',
    { tag: ['@w1080', '@tall'] },
    async ({ page, context }) => {
      await setCalendarApp(APP);
      await enter(context, 'wall');
      await openWall(page);
      const asked = await askedFor(page);
      const link = `intent:#Intent;component=${APP};end`;

      await press(page.getByTestId('family-calendar'));
      await expect.poll(() => asked).toEqual([link]);
      await expect(page.getByText('The calendar did not open.')).toBeVisible();
      await expect(page.getByTestId('scene-home')).toBeVisible();

      // The calendar room has the same button, with the way by hand beside it.
      await press(page.getByTestId('room-calendar'));
      const room = page.getByTestId('scene-calendar');
      await settle(page);
      await expect(room.getByText('Swipe up from the bottom edge.')).toBeInViewport({ ratio: 1 });
      const back = (await room.getByText(/^To come back/).boundingBox())!;
      const home = (await room.getByTestId('go-home').boundingBox())!;
      expect(back.y + back.height, 'the last words end above the controls').toBeLessThanOrEqual(home.y);
      await press(room.getByTestId('open-family-calendar'));
      await expect.poll(() => asked).toEqual([link, link]);
    },
  );
});
