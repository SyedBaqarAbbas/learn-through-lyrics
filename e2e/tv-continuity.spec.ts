import { expect, test, type Page } from '@playwright/test';
import { activeScore, mockTvPlayer, openTvLesson } from './tvPlayer';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const question = (page: Page) => page.locator('.exercise .eyebrow').first();
const calls = (page: Page) => page.evaluate(() => window.tvPlayer.calls);

async function begin(page: Page, next = 10) {
  await mockTvPlayer(page);
  await openTvLesson(page, `Start,Duration,Text\n0,6,rain\n${next},6,clouds`);
  await button(page, 'Quiz').click();
  await expect(button(page, 'rain')).toBeEnabled();
  await page.evaluate(() => { window.tvPlayer.calls.length = 0; });
}

async function at(page: Page, seconds: number) {
  await page.evaluate(time => { window.tvPlayer.time = time; }, seconds);
  await expect(page.locator('progress')).toHaveJSProperty('value', seconds * 1000);
}

test('an early answer plays the whole gap and changes questions at the next timestamp without player commands', async ({ page }) => {
  await begin(page);
  await at(page, 2);
  await button(page, 'rain').click();
  await at(page, 6);
  await expect(button(page, 'Pause')).toBeVisible();
  await at(page, 9.999);
  await expect(question(page)).toContainText('Question 1/2');
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await at(page, 10);
  await expect(question(page)).toContainText('Question 2/2');
  await expect(page.locator('.choices button').first()).toBeFocused();
  expect(await calls(page)).toEqual([]);
  await at(page, 16);
  await expect(button(page, 'Play')).toBeVisible();
  await expect(question(page)).toContainText('Question 2/2');
  expect(await calls(page)).toEqual(['pause']);
});

test('a late answer resumes from the automatic stop without skipping the instrumental', async ({ page }) => {
  await begin(page);
  await at(page, 6);
  await expect(button(page, 'Play')).toBeVisible();
  await button(page, 'clouds').click();
  await expect(page.getByRole('status')).toHaveText('Try again');
  expect(await calls(page)).toEqual(['pause']);
  await button(page, 'rain').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await at(page, 8);
  await expect(question(page)).toContainText('Question 1/2');
  await at(page, 10.04);
  await expect(question(page)).toContainText('Question 2/2');
  expect(await calls(page)).toEqual(['pause', 'play']);
});

test('touching cues flow through at the selected speed and retry starts on the new question', async ({ page }) => {
  await begin(page, 6);
  await button(page, '1×').click();
  await expect(page.getByRole('dialog').getByRole('button', { name: '1×', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(button(page, '1.25×')).toBeFocused();
  await button(page, 'rain').click();
  await at(page, 5.99);
  await expect(question(page)).toContainText('Question 1/2');
  await at(page, 6.02);
  await expect(question(page)).toContainText('Question 2/2');
  expect(await calls(page)).toEqual([]);
  expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(1.25);
  await page.evaluate(() => window.tvPlayer.fail(5));
  await button(page, 'Retry').click();
  await expect(button(page, 'clouds')).toBeEnabled();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(6);
});

test('pausing during the gap leaves the next question locked until playback resumes', async ({ page }) => {
  await begin(page);
  await button(page, 'rain').click();
  await at(page, 7);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await expect(button(page, 'Play')).toBeFocused();
  await page.evaluate(() => window.tvMedia?.('next'));
  await expect(question(page)).toContainText('Question 1/2');
  await page.keyboard.press('Enter');
  await at(page, 10);
  await expect(question(page)).toContainText('Question 2/2');
  expect(await calls(page)).toEqual(['pause', 'play']);
});

test('the offline recording plays across the first gap without a pause or seek', async ({ page }) => {
  await page.goto('/tv.html');
  await button(page, 'Open lesson').click();
  await button(page, 'Quiz').click();
  const audio = page.locator('audio');
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0.5);
  await audio.evaluate(el => {
    for (const name of ['pause', 'seeking']) {
      el.addEventListener(name, () => { el.setAttribute('data-interruption', name); });
    }
  });
  await button(page, 'train').click();
  await expect(question(page)).toContainText('Question 2/6');
  expect(await audio.getAttribute('data-interruption')).toBeNull();
  expect(await audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThanOrEqual(4.4);
  await expect(button(page, 'Pause')).toBeVisible();
});

test('TV relaunch focuses the unfinished quiz with search one press away', async ({ page }) => {
  await begin(page);
  await button(page, 'clouds').click();
  await button(page, 'rain').click();
  await at(page, 10);
  await expect(question(page)).toContainText('Question 2/2');
  await page.reload();
  await expect(button(page, 'Continue')).toBeFocused();
  await expect(page.locator('.feature')).toContainText('My video');
  await expect(page.locator('.feature')).toContainText('Quiz · Question 2 of 2');
  await expect(page.locator('.feature')).toContainText('1 to review');
  await page.keyboard.press('ArrowUp');
  await expect(button(page, 'Search music')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(question(page)).toContainText('Question 2/2');
});

for (const rate of [0.75, 1.5]) {
  test(`Library and reload restore ${rate}× in the TV control and player`, async ({ page }) => {
    await begin(page);
    await button(page, '1×').click();
    await button(page, rate + '×').click();
    await button(page, 'rain').click();
    await at(page, 10);
    await expect(question(page)).toContainText('Question 2/2');
    await button(page, 'rain').click();
    for (const leave of ['Library', 'reload']) {
      if (leave === 'Library') await button(page, 'Library').click();
      else await page.reload();
      await button(page, 'Continue').click();
      await expect(question(page)).toContainText('Question 2/2');
      await expect(button(page, 'clouds')).toBeEnabled();
      await expect(button(page, 'rain')).toBeDisabled();
      await expect(activeScore(page, 8)).toBeVisible();
      await expect(button(page, rate + '×')).toBeVisible();
      expect(await page.evaluate(() => window.tvPlayer.rate)).toBe(rate);
    }
  });
}
