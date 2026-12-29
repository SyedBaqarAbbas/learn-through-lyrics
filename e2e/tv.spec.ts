import { test, expect, type Page } from '@playwright/test';
import { activeScore, finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });

async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}

test('opens, plays, moves between lines and returns with the remote', async ({ page }) => {
  await page.goto('/tv.html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Open lesson')).toBeFocused();
  await press(page, 'Enter');
  await expect(button('Play')).toBeFocused();
  await press(page, 'Enter');
  await expect(button('Pause')).toBeFocused();
  await expect(page.locator('.now')).toBeVisible();
  await press(page, 'Enter', 'ArrowRight');
  await expect(button('Next line')).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByText('Line 2 of 6')).toBeVisible();
  await press(page, 'Escape');
  await expect(button('Open lesson')).toBeFocused();
  await press(page, 'ArrowUp', 'ArrowRight', 'Enter');
  await expect(page.getByRole('heading', { name: 'Add a lesson' })).toBeVisible();
  await press(page, 'Escape');
  await expect(button('Add lesson')).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(button('Open lesson')).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByText('Line 2 of 6')).toBeVisible();
});

test('waits on a quiz line, allows retries and completes the offline lesson', async ({ page }) => {
  await page.goto('/tv.html');
  await expect(page.getByRole('button', { name: 'Open lesson' })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
  await press(page, 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter');
  const choices = page.locator('.choices button');
  await expect(choices.first()).toBeFocused();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible({ timeout: 6500 });
  if (await choices.first().innerText() === 'train') await press(page, 'ArrowRight');
  const wrong = await page.locator('.choices :focus').innerText();
  await press(page, 'Enter');
  await expect(page.getByText(/Try again/)).toBeVisible();
  await page.getByRole('button', { name: 'train', exact: true }).click();
  await expect(activeScore(page, 10)).toBeVisible();
  test.setTimeout(45000);
  for (const [i, word] of ['pink', 'put', 'spread', 'mile', 'slowly'].entries()) {
    await expect(page.locator('.exercise')).toContainText('Question ' + (i + 2) + '/6');
    await page.getByRole('button', { name: word, exact: true }).click();
  }
  await expect(page.getByText('Lesson complete')).toBeVisible();
  await expect(page.getByText('Outstanding work!')).toBeVisible();
  await expect(page.getByText('86%')).toBeVisible();
  await expect(page.getByText('Words to revise (1)')).toBeVisible();
  await expect(page.locator('.review h4')).toHaveText('train');
  await expect(page.locator('.review p')).toHaveText('We caught the last train to the sea.');
  await expect(page.locator('.review s')).toHaveText(wrong);
  await expect(page.getByRole('button', { name: 'Retry 1 missed word' })).toBeFocused();
  await press(page, 'ArrowRight');
  await expect(page.getByRole('button', { name: 'Practice again · All 6 questions' })).toBeFocused();
  await press(page, 'Enter');
  await expect(choices.first()).toBeFocused();
});

async function importLesson(page: Page, text: string) {
  await mockTvPlayer(page);
  await openTvLesson(page, text);
}

test('accepts an incoming project, reopens it from storage and removes it', async ({ page }) => {
  const play = page.getByRole('button', { name: 'Play', exact: true });
  const open = page.getByRole('button', { name: 'Open lesson', exact: true });
  await importLesson(page, 'Start,Duration,Text\n0,3,First line\n3,4,Second line');
  await expect(play).toBeFocused();
  await press(page, 'ArrowRight', 'Enter');
  await expect(page.getByText('Line 2 of 2')).toBeVisible();
  await page.reload();
  const lesson = page.getByRole('button', { name: /^My video.*Example.csv/ });
  await expect(lesson).toBeVisible();
  await expect(open).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(lesson).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByText('Line 2 of 2')).toBeVisible();
  await expect(play).toBeFocused();
  await press(page, 'Escape');
  await expect(open).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(lesson).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(page.getByRole('button', { name: 'Remove My video', exact: true })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await press(page, 'ArrowRight', 'Enter');
  await expect(page.getByText(/to send a video/)).toBeVisible();
  await expect(lesson).toHaveCount(0);
});

test('keeps mistakes from both sides of a mid-quiz reload and after completion', async ({ page }) => {
  await importLesson(page, 'Start,Duration,Text\n0,6,rain\n6,6,clouds');
  await page.getByRole('button', { name: 'Quiz', exact: true }).click();
  const choices = page.locator('.choices button');
  await expect(page.getByText(/At zero, mistakes cost no points/)).toBeVisible();
  await choices.filter({ hasNotText: /^rain$/ }).first().click();
  await page.getByRole('button', { name: 'rain', exact: true }).click();
  await finishClip(page);
  await expect(page.locator('.exercise')).toContainText('Question 2/2');

  async function reopen() {
    await page.reload();
    await page.getByRole('button', { name: /^My video.*Example.csv/ }).click();
  }
  await reopen();
  await expect(activeScore(page, 10)).toBeVisible();
  await choices.filter({ hasNotText: /^clouds$/ }).first().click();
  await page.getByRole('button', { name: 'clouds', exact: true }).click();
  await finishClip(page);
  await expect(page.getByText('Lesson complete')).toBeVisible();
  await reopen();
  await expect(page.locator('.result dd')).toHaveText(['18', '50%', '2 / 2', '2']);
  await expect(page.locator('.summary')).toContainText('rain');
  await expect(page.locator('.summary')).toContainText('clouds');
  await page.getByRole('button', { name: 'Practice again' }).click();
  await expect(activeScore(page, 0)).toBeVisible();
  await page.getByRole('button', { name: 'rain', exact: true }).click();
  await finishClip(page);
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await page.getByRole('button', { name: 'clouds', exact: true }).click();
  await finishClip(page);
  await expect(page.getByText('Flawless Victory!')).toBeVisible();
  await expect(page.locator('.summary')).not.toContainText('rain');
  await expect(page.locator('.summary')).not.toContainText('clouds');
});

test('groups wrong guesses by word and scrolls the full review with the D-pad', async ({ page }) => {
  const words = ['blue', 'orange', 'green', 'purple', 'red'];
  await importLesson(page, 'Start,Duration,Text\n' + words.map((word, i) => [i * 6, 6, word].join(',')).join('\n'));
  await page.getByRole('button', { name: 'Type', exact: true }).click();
  const input = page.getByPlaceholder('Missing word');
  async function submit(value: string) {
    await input.fill(value);
    await input.press('Enter');
  }
  await submit('first guess');
  for (const word of words) {
    await submit('second guess');
    await submit(word);
    await finishClip(page);
  }
  const review = page.getByRole('region', { name: 'Missed words' });
  const phrases = review.getByRole('button', { name: /Replay phrase/ });
  await expect(phrases.first()).toBeFocused();
  await expect(review.getByRole('article')).toHaveCount(5);
  await expect(review.getByRole('article').first().locator('s')).toHaveText(['first guess', 'second guess']);
  await expect(page.locator('.result dd')).toHaveText(['42', '45%', '5 / 5', '6']);
  await expect(review.getByText('red', { exact: true }).first()).not.toBeInViewport();
  for (let i = 1; i < words.length; i++) {
    await press(page, 'ArrowDown');
    await expect(phrases.nth(i)).toBeFocused();
  }
  await expect(review.getByText('red', { exact: true }).first()).toBeInViewport({ ratio: 1 });
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Back to results' })).toBeFocused();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(24);
  await finishClip(page);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await press(page, 'Escape');
  await expect(phrases.last()).toBeFocused();
  await press(page, 'ArrowDown');
  await expect(page.getByRole('button', { name: 'Retry 5 missed words' })).toBeFocused();
  for (let i = words.length - 1; i >= 0; i--) {
    await press(page, 'ArrowUp');
    await expect(phrases.nth(i)).toBeFocused();
  }
  await expect(review.getByText('first guess')).toBeInViewport({ ratio: 1 });
  await press(page, 'ArrowUp');
  await expect(page.getByRole('button', { name: 'Type', exact: true })).toBeFocused();
  await press(page, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeFocused();
  await press(page, 'Enter');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
});
