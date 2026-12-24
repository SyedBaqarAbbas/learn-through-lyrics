import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('retry two missed words, resume the second and retain the original six-question result', async ({ page }) => {
  await page.goto('/tv.html');
  await button(page, 'Open lesson').click();
  await button(page, 'Quiz').click();
  const audio = page.locator('audio');
  const jump = (seconds: number) => audio.evaluate((el, time) => { (el as HTMLAudioElement).currentTime = time; }, seconds);
  const prompt = page.locator('.exercise');
  const wrong = (word: string) => page.locator('.choices button:enabled').filter({ hasNotText: word }).first();
  const words = ['train', 'pink', 'put', 'spread', 'mile', 'slowly'];
  for (const [i, word] of words.entries()) {
    await expect(prompt).toContainText('Question ' + (i + 1) + '/6');
    if (i === 0) await wrong(word).click();
    if (i === 0 || i === 4) await wrong(word).click();
    await button(page, word).click();
    await jump([4.42, 8.39, 12.4, 16.36, 20.36, 22.06][i]);
  }

  const score = page.locator('.result dd');
  const guesses = page.locator('.review s');
  const retry = button(page, 'Retry 2 missed words');
  const repeat = button(page, 'Practice again · All 6 questions');
  await expect(score).toHaveText(['58', '67%', '6 / 6', '3']);
  await expect(guesses).toHaveCount(3);
  const original = await guesses.allTextContents();
  await expect(repeat).toBeInViewport({ ratio: 1 });
  await expect(retry).toBeInViewport({ ratio: 1 });
  await button(page, 'Replay phrase for train, question 1').focus();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Replay phrase for mile, question 5')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lyrics')).toContainText('We missed our stop by half a mile.');
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThanOrEqual(16.34);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Replay phrase for mile, question 5')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(retry).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(prompt).toContainText('Missed word 1 of 2');
  await expect(button(page, 'train')).toBeEnabled();
  await expect(button(page, 'Restart quiz')).toHaveCount(0);
  await button(page, 'train').click();
  await jump(3.58);
  await expect(prompt).toContainText('Missed word 2 of 2');
  await expect(page.locator('.exercise h2')).toHaveText('We missed our stop by half a ____');
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThanOrEqual(16.34);
  const rejected = await wrong('mile').innerText();
  await wrong('mile').click();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Continue')).toBeFocused();
  await page.reload();
  await expect(page.locator('.feature')).toContainText('Quiz · Missed word 2 of 2');
  await button(page, 'Continue').click();
  await expect(prompt).toContainText('Missed word 2 of 2');
  await expect(button(page, 'mile')).toBeEnabled();
  await expect(button(page, rejected)).toBeDisabled();
  await button(page, 'Back to results').click();
  await expect(score).toHaveText(['58', '67%', '6 / 6', '3']);
  await expect(guesses).toHaveText(original);
  await button(page, 'Resume 1 missed word').click();
  await button(page, 'mile').click();
  await jump(19.55);
  await expect(page.getByText('Practiced 2 of 2')).toBeVisible();
  await page.reload();
  await button(page, 'Open lesson').click();
  await expect(page.getByText('Practiced 2 of 2')).toBeVisible();
  await expect(score).toHaveText(['58', '67%', '6 / 6', '3']);
  await expect(guesses).toHaveText(original);
  await repeat.click();
  await expect(prompt).toContainText('Question 1/6');
  await expect(page.getByText('0 pts')).toBeVisible();
});

test('a text-only Type drill targets just the missed blanks of one Expert question', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,alpha beta gamma delta');
  await button(page, 'Type').click();
  for (const next of ['Intermediate', 'Advanced', 'Expert']) {
    await page.locator('button.level').click();
    const dialog = page.getByRole('dialog', { name: `Switch Type to ${next}?` });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Next round' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Restart round' }).click();
    await expect(button(page, next.toLowerCase())).toBeVisible();
  }
  await expect(page.locator('.exercise')).toContainText('Blank 1/4');
  await page.evaluate(() => window.tvPlayer.fail(150));
  await button(page, 'Text only').click();
  const input = page.getByPlaceholder('Missing word');
  async function answer(word: string) {
    await input.fill(word);
    await input.press('Enter');
  }
  for (const word of ['alpha', 'wrong', 'beta', 'gamma', 'wrong', 'delta']) await answer(word);
  await expect(page.locator('.result dd')).toHaveText(['10', '67%', '1 / 1', '2']);
  await button(page, 'Retry 2 missed words').click();
  const prompt = page.locator('.exercise h2');
  await expect(prompt).toHaveText('alpha ____ gamma delta');
  await answer('wrong');
  await expect(page.getByRole('status')).toHaveText('Try again');
  await answer('beta');
  await expect(prompt).toHaveText('alpha beta gamma ____');
  await expect(input).toBeFocused();
  await answer('delta');
  await expect(page.getByText('Practiced 2 of 2')).toBeVisible();
  await expect(page.locator('.result dd')).toHaveText(['10', '67%', '1 / 1', '2']);
  await expect(page.locator('.review s')).toHaveText(['wrong', 'wrong']);
});

test('offline Quiz recalls both normalized copies and retries a miss without changing points', async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,1,Hola\n1,1,¡HOLA!');
  await button(page, 'No video').click();
  await button(page, 'Quiz').click();
  const input = page.getByPlaceholder('Missing word');
  await expect(input).toBeFocused();
  await expect(page.locator('.choices button')).toHaveCount(0);
  await button(page, 'Check').click();
  await expect(page.getByText('0 pts')).toBeVisible();
  await input.fill('otro');
  await input.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Try again');
  await input.fill('hola');
  await input.press('Enter');
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(page.getByText('10 pts')).toBeVisible();
  await input.fill('hola');
  await input.press('Enter');
  const results = page.locator('.result dd');
  await expect(results).toHaveText(['20', '67%', '2 / 2', '1']);
  await button(page, 'Retry 1 missed word').click();
  await expect(input).toBeFocused();
  await input.fill('hola');
  await input.press('Enter');
  await expect(page.getByText('Practiced 1 of 1')).toBeVisible();
  await expect(results).toHaveText(['20', '67%', '2 / 2', '1']);
});
