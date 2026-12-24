import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function finishStarter(page: Page, misses: Record<string, number>) {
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
    for (let attempt = 0; attempt < (misses[word] ?? 0); attempt++) await wrong(word).click();
    await button(page, word).click();
    await jump([4.42, 8.39, 12.4, 16.36, 20.36, 22.06][i]);
  }
  return { audio, jump, prompt, wrong };
}

test('offline starter meaning keeps the score visible and Back returns to put', async ({ page }) => {
  await finishStarter(page, { put: 1 });
  const score = page.locator('.result dd');
  const totals = ['58', '86%', '6 / 6', '1'];
  await expect(score).toHaveText(totals);
  await page.context().setOffline(true);
  await button(page, 'Replay phrase for put, question 3').focus();
  await page.keyboard.press('ArrowRight');
  const meaning = button(page, 'Meaning of put');
  await expect(meaning).toBeFocused();
  await page.keyboard.press('Enter');
  const definition = page.getByText('Placed the bag beside the door.');
  await expect(definition).toBeInViewport({ ratio: 1 });
  await expect(score).toHaveText(totals);
  await expect(score.first()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(definition).toHaveCount(0);
  await expect(meaning).toBeFocused();
  await expect(score).toHaveText(totals);
  await expect(page.locator('.review s')).toHaveCount(1);
});

test('retry two missed words, resume the second and retain the original six-question result', async ({ page }) => {
  const { audio, jump, prompt, wrong } = await finishStarter(page, { train: 2, mile: 1 });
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
  const remaining = page.getByRole('heading', { name: 'Words to revise (1)' });
  await expect(remaining).toBeVisible();
  await button(page, 'Done').click();
  await expect(page.locator('.feature')).toContainText('1 to review');
  await expect(button(page, 'Open lesson')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(remaining).toBeVisible();
  await button(page, 'Replay phrase for mile, question 5').focus();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Resume 1 missed word')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(prompt).toContainText('Missed word 2 of 2');
  await button(page, 'mile').click();
  await jump(19.55);
  await expect(page.getByText('Practiced 2 of 2')).toBeVisible();
  const complete = page.getByRole('heading', { name: 'Review complete' });
  await expect(complete).toBeVisible();
  await expect(retry).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.feature')).toContainText('0 to review');
  await expect(button(page, 'Open lesson')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(complete).toBeVisible();
  await expect(button(page, 'Repeat review · 2 words')).toBeVisible();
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
  await expect(page.locator('.summary')).toContainText('4 of 6 submissions correct');
  await expect(page.locator('.summary')).not.toContainText(/first try|listening|replay phrase/i);
  const retry = button(page, 'Retry 2 missed words');
  await retry.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.review article').last().getByText('Meaning unavailable')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(retry).toBeFocused();
  await retry.click();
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

  await page.context().setOffline(true);
  await page.locator('.review article').last().getByText('Meaning unavailable').focus();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Repeat review · 2 words')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(prompt).toHaveText('alpha ____ gamma delta');
  await answer('beta');
  await expect(prompt).toHaveText('alpha beta gamma ____');
  await answer('delta');
  await expect(page.getByRole('heading', { name: 'Review complete' })).toBeVisible();
  await expect(page.locator('.result dd')).toHaveText(['10', '67%', '1 / 1', '2']);
  await expect(page.locator('.review s')).toHaveText(['wrong', 'wrong']);
});
