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
    page.getByRole('button', { name: 'Hint' }), page.getByRole('button', { name: 'Letters' }), page.getByRole('button', { name: 'Replay' })]) {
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
  await expect(page.locator('.summary')).toContainText('first try');
  await expect(page.locator('.summary')).not.toContainText(/assisted|listening/i);
  await expect(page.locator('.summary dd')).toHaveText(['20', '100%', '2 / 2', '0']);
});

test('Type offers assisted remote spelling at 720p and labels the result', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,Train');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Type').click();
  await expect(page.getByPlaceholder('Missing word')).toBeFocused();
  const press = (key: string) => page.keyboard.press(key);
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']) await press(key);
  await expect(button('a')).toBeFocused();
  await expect(page.locator('.letter-bank')).toBeInViewport({ ratio: 1 });
  for (const [letter, ...moves] of [['t', 'Left'], ['r', 'Left'], ['a', 'Right', 'Right'], ['i', 'Right'], ['n', 'Right']]) {
    for (const move of moves) await press('Arrow' + move);
    await expect(button(letter)).toBeFocused();
    await press('Enter');
  }
  await expect(page.locator('.letter-bank b')).toHaveText('train');
  await press('ArrowDown');
  await expect(button('Check')).toBeFocused();
  await press('Enter');
  await expect(page.getByRole('status')).toHaveText('Correct!');
  await finishClip(page);
  await expect(page.locator('.summary')).toContainText('Assisted');
  await expect(page.locator('.summary')).not.toContainText(/first try|flawless|perfect|listening/i);
  await expect(page.locator('.summary dd')).toHaveText(['10', '100%', '1 / 1', '0']);
  await expect(page.locator('.summary')).toContainText('1 of 1 submissions correct');
  await expect(button('Quiz')).toBeEnabled();
});

test('a silent letter hint counts as help even with no rejected answers', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,parcel');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Type').click();
  await button('No video').click();
  await expect(button('Replay')).toHaveCount(0);
  await button('Hint').click();
  const input = page.getByPlaceholder('Missing word');
  await input.fill('parcel');
  await input.press('Enter');
  await expect(page.locator('.summary dd')).toHaveText(['10', '100%', '1 / 1', '0']);
  await expect(page.locator('.summary')).toContainText('Assisted · Text only');
  await expect(page.locator('.summary')).not.toContainText(/first try|flawless|perfect|listening/i);
});
