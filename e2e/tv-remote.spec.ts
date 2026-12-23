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
