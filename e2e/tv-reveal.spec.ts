import { expect, test } from '@playwright/test';
import { finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test('Type offers a remote reveal, resumes the retype and reviews the original guesses', async ({ page }) => {
  const tv = { width: 1280, height: 720 };
  const keyboard = { ...tv, height: 400 };
  await page.setViewportSize(tv);
  await mockTvPlayer(page);
  await openTvLesson(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.getByPlaceholder('Missing word');
  const gap = page.locator('.exercise strong');
  const submit = async (value: string) => {
    await input.fill(value);
    await input.press('Enter');
  };

  await button('Type').click();
  await expect(input).toBeFocused();
  await page.setViewportSize(keyboard);
  await submit('ran');
  await expect(button('Reveal')).toHaveCount(0);
  await page.setViewportSize(tv); // Android Back closes the keyboard first.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(button('Hint')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(gap).toHaveText('r____');
  await expect(input).toBeFocused();
  await page.setViewportSize(keyboard);
  await submit('rayn');
  for (const item of [gap, input, button('Check'), button('Reveal'), button('Replay')]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize(tv);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(button('Reveal')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await page.setViewportSize(keyboard);
  await expect(gap).toHaveText('rain');
  await expect(gap).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('status')).toHaveText('Retype the word');

  await page.setViewportSize(tv);
  await page.keyboard.press('Escape');
  await expect(button('Continue')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(input).toBeFocused();
  await page.setViewportSize(keyboard);
  await expect(gap).toHaveText('rain');
  await expect(input).toBeInViewport({ ratio: 1 });
  await submit('rain');
  await finishClip(page);
  await expect(page.locator('.exercise')).toContainText('Question 2/2');
  await expect(input).toBeFocused();
  await expect(gap).toHaveText('____');
  await submit('clouds');
  await page.setViewportSize(tv);
  await finishClip(page);
  await expect(page.locator('.summary dd')).toHaveText(['20', '50%', '2 / 2', '2']);
  await expect(page.locator('.review h4')).toHaveText('rain');
  await expect(page.locator('.review')).toContainText('Answer revealed');
  await expect(page.locator('.review s')).toHaveText(['ran', 'rayn']);
});
