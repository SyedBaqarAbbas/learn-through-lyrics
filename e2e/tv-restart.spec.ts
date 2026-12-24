import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const question = (page: Page) => page.locator('.exercise .eyebrow').first();
const restart = (page: Page) => page.locator('.controls').getByRole('button', { name: 'Restart quiz' });

async function confirmRestart(page: Page) {
  await expect(page.getByRole('dialog', { name: 'Restart quiz?' })).toBeVisible();
  await expect(button(page, 'Cancel')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Restart quiz' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the remote can cancel or restart from a later question without disturbing Type', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n2,6,rain\n8,6,clouds wind snow');
  await expect(restart(page)).toHaveCount(0);
  await button(page, 'Type').click();
  await expect(restart(page)).toHaveCount(0);
  await page.getByPlaceholder('Missing word').fill('rain');
  await page.getByPlaceholder('Missing word').press('Enter');
  await button(page, 'Quiz').click();
  await button(page, 'beginner').click();
  await expect(page.locator('.choices button:enabled')).toHaveCount(4);
  await button(page, 'rain').click();
  await page.evaluate(() => { window.tvPlayer.time = 8.2; });
  await expect(question(page)).toContainText('Question 2/2');
  await button(page, 'rain').click();
  await expect(page.getByText('8 pts')).toBeVisible();

  for (const width of [960, 1280, 1920]) {
    await page.setViewportSize({ width, height: width * 9 / 16 });
    const controls = page.locator('.controls');
    expect(await controls.evaluate(row => row.scrollWidth <= row.clientWidth)).toBe(true);
    await expect(restart(page)).toBeInViewport({ ratio: 1 });
  }
  await button(page, 'intermediate').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(restart(page)).toBeFocused();
  for (const key of ['Escape', 'Enter']) {
    await page.keyboard.press('Enter');
    await expect(button(page, 'Cancel')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(2);
    await page.keyboard.press(key);
    await expect(restart(page)).toBeFocused();
    await expect(button(page, 'Pause')).toBeVisible();
    await expect(question(page)).toContainText('Question 2/2');
    await expect(button(page, 'rain')).toBeDisabled();
    await expect(page.getByText('8 pts')).toBeVisible();
  }
  await page.keyboard.press('Enter');
  await confirmRestart(page);
  await page.keyboard.press('Enter'); // a duplicate OK must not submit the first answer
  await expect(question(page)).toContainText('Question 1/2');
  await expect(page.getByRole('status')).toHaveText('Fill the gap');
  await expect(page.getByText('0 pts')).toBeVisible();
  await expect(button(page, 'intermediate')).toBeVisible();
  await expect(page.locator('.choices button:enabled')).toHaveCount(4);
  await expect(page.locator('.choices button').first()).toBeFocused();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(2);

  await page.reload();
  await page.locator('.project').click();
  await expect(question(page)).toContainText('Question 1/2');
  await expect(page.getByText('0 pts')).toBeVisible();
  await button(page, 'Type').click();
  await expect(page.getByText('10 pts')).toBeVisible();
});

test('restarting on the first question clears partial blanks and mistakes and keeps text-only practice', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,alpha beta gamma delta');
  await button(page, 'Quiz').click();
  for (const level of ['beginner', 'intermediate', 'advanced']) await button(page, level).click();
  await page.evaluate(() => window.tvPlayer.fail(150));
  await button(page, 'Text only').click();
  await button(page, 'alpha').click();
  await button(page, 'gamma').click();
  await expect(question(page)).toContainText('Blank 2/4');
  await restart(page).click();
  await confirmRestart(page);
  await expect(question(page)).toContainText('Blank 1/4');
  await expect(page.getByRole('heading', { name: 'Text only' })).toBeVisible();
  await expect(page.locator('.choices button').first()).toBeFocused();
  for (const word of ['alpha', 'beta', 'gamma', 'delta']) await button(page, word).click();
  await expect(page.locator('.summary dd')).toHaveText(['10', '100%', '1 / 1', '0']);
  await expect(button(page, 'Practice again · 1 question')).toBeFocused();
});

test('cancelling a restart while paused does not start playback or advance a solved question', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,rain\n10,6,clouds');
  await button(page, 'Quiz').click();
  await button(page, 'rain').click();
  await page.evaluate(() => { window.tvPlayer.time = 7; });
  await expect(page.locator('progress')).toHaveJSProperty('value', 7000);
  await page.evaluate(() => window.tvMedia?.('pause'));
  await restart(page).click();
  await expect(button(page, 'Cancel')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Play')).toBeVisible();
  await expect(question(page)).toContainText('Question 1/2');
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await expect(page.getByText('10 pts')).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(7);
});
