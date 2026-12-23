import { test, expect } from '@playwright/test';
import { finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test('wraps long answer labels and lets the D-pad read even taller choices', async ({ page }) => {
  const answer = 'אור'.repeat(27);
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,' + answer);
  await page.getByRole('button', { name: 'Quiz', exact: true }).click();
  await finishClip(page);
  const choice = page.getByRole('button', { name: answer, exact: true });
  await expect(choice).toBeEnabled();
  for (const width of [960, 1280, 1920]) {
    await page.setViewportSize({ width, height: width * 9 / 16 });
    await choice.focus();
    await expect(choice).toBeInViewport({ ratio: 1 });
    expect(await choice.evaluate(button => {
      const contents = document.createRange();
      contents.selectNodeContents(button);
      const text = contents.getBoundingClientRect();
      const bounds = button.getBoundingClientRect();
      return text.top >= bounds.top && text.bottom <= bounds.bottom;
    })).toBe(true);
  }

  // A choice taller than the panel should scroll before focus moves away.
  const veryLong = answer.repeat(5);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,' + veryLong);
  await page.getByRole('button', { name: 'Quiz', exact: true }).click();
  await finishClip(page);
  const tall = page.getByRole('button', { name: veryLong, exact: true });
  await expect(tall).toBeEnabled();
  await tall.focus();
  const panel = page.locator('.exercise');
  await panel.evaluate(node => { node.scrollTop = 0; });
  await page.keyboard.press('ArrowDown');
  await expect(tall).toBeFocused();
  const scrolled = await panel.evaluate(node => node.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  await page.keyboard.press('ArrowUp');
  await expect(tall).toBeFocused();
  expect(await panel.evaluate(node => node.scrollTop)).toBeLessThan(scrolled);
});

test('Type keeps the prompt and answer together when the TV keyboard resizes the window', async ({ page }) => {
  const tv = { width: 1280, height: 720 };
  await page.setViewportSize(tv);
  await mockTvPlayer(page);
  // This cue puts the blank on the last line of a scrollable prompt.
  const word = 'extraordinary';
  await openTvLesson(page, 'Start,Duration,Text\n0.7,6,' + (word + ' ').repeat(18) + '\n7,6,clouds');
  await page.getByRole('button', { name: 'Type', exact: true }).click();
  const input = page.getByPlaceholder('Missing word');
  const check = page.getByRole('button', { name: 'Check', exact: true });
  await expect(input).toBeFocused();

  // The 720p TV emulator leaves 400 pixels above the keyboard.
  await page.setViewportSize({ ...tv, height: 400 });
  await page.keyboard.type(word);
  await expect(input).toHaveValue(word);
  for (const item of [page.locator('.exercise strong'), input, check,
    page.getByRole('button', { name: 'Hint' }), page.getByRole('button', { name: 'Replay' })]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }

  // Android handles Back while the keyboard is open, restoring the WebView height.
  await page.setViewportSize(tv);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(word);
  await page.keyboard.press('ArrowRight');
  await expect(check).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await finishClip(page);
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await expect(input).toBeFocused();
  await page.setViewportSize({ ...tv, height: 400 });
  await page.keyboard.type('clouds');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await page.setViewportSize(tv);
  await finishClip(page);
  await expect(page.locator('.summary dd')).toHaveText(['20', '100%', '2 / 2', '0']);
});
