import { readFile } from 'node:fs/promises';
import { test, expect, type FileChooser, type Page } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

const option = (page: Page, word: string) => page.getByRole('button', { name: new RegExp('^[1-4] ' + word + '$') });

async function partialQuiz(page: Page) {
  await mockTvPlayer(page);
  await page.goto('/');
  await page.getByRole('button', { name: /paste link/i }).click();
  await page.getByPlaceholder(/paste a public youtube video url/i).fill('https://youtu.be/abcdefghijk');
  await page.getByRole('button', { name: /upload subtitles/i }).click();
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
    name: 'rain.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Start,Duration,Text\n0,6,rain\n6,6,clouds gather'),
  });
  await page.waitForFunction(() => !!window.tvPlayer);
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await page.getByRole('combobox').selectOption('expert');
  await page.getByRole('button', { name: 'Restart quiz' }).click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await option(page, 'rain').click();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await page.evaluate(() => { window.tvPlayer.time = 12.5; });
  await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(2);
  await option(page, 'clouds').click();
  const wrong = page.getByRole('button', { name: /^[1-4] (?!gather$)/ }).first();
  const name = (await wrong.innerText()).replace(/\s+/g, ' ').trim();
  await wrong.click();
  return name;
}

async function expectPartial(page: Page, rejection: string) {
  await expect(page.getByRole('combobox')).toHaveValue('expert');
  await expect(page.getByText('Blank 2 of 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: rejection, exact: true })).toBeDisabled();
  await expect(option(page, 'gather')).toBeEnabled();
  await expect(page.getByText(/Score:\s*8/)).toBeVisible();
  await expect(page.getByText(/Accuracy:\s*67%/)).toBeVisible();
}

test('MCQ keeps the unfinished blank through Karaoke, reload, completion and review', async ({ page }) => {
  const rejection = await partialQuiz(page);
  await page.getByRole('button', { name: /^karaoke$/i }).click();
  await page.getByRole('button', { name: /multiple choice/i }).click();
  await expectPartial(page, rejection);

  await page.reload();
  await page.locator('main h4').first().click();
  await expectPartial(page, rejection);
  await expect.poll(() => page.evaluate(() => window.tvPlayer?.time)).toBe(11.95);
  expect(await page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(2);
  await option(page, 'gather').click();
  await expect(page.getByText(/Words to Revise \(1\)/)).toBeVisible();
  await expect(page.getByText('75%', { exact: true })).toBeVisible();
  await page.reload();
  await page.locator('main h4').first().click();
  await expect(page.getByText(/Words to Revise \(1\)/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Meaning of gather', exact: true })).toBeVisible();
});

test('a saved project download restores a partially solved question in a fresh browser', async ({ page, browser }) => {
  const rejection = await partialQuiz(page);
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Export Project JSON').click(),
  ]);
  const fresh = await browser.newPage();
  try {
    await fresh.setViewportSize({ width: 1280, height: 720 });
    await mockTvPlayer(fresh);
    await fresh.goto(page.url());
    await fresh.locator('input[type=file][accept=".json"]').setInputFiles(await download.path());
    await expectPartial(fresh, rejection);
    await expect(fresh.getByRole('heading', { name: /abcdefghijk/ })).toBeVisible();
    await expect(fresh.getByRole('heading', { name: /abcdefghijk/ })).toBeInViewport({ ratio: 1 });
    await expect(fresh.getByRole('combobox')).toBeInViewport({ ratio: 1 });
    await expect(fresh.getByRole('button', { name: 'Restart quiz' })).toBeInViewport({ ratio: 1 });
    await expect(fresh.getByRole('button', { name: /Replay Line/ })).toBeInViewport({ ratio: 1 });
    await expect(fresh.getByRole('button', { name: '0.75x', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(option(fresh, 'gather')).toBeInViewport({ ratio: 1 });
    await option(fresh, 'gather').click();
    await expect(fresh.getByText(/Words to Revise \(1\)/)).toBeVisible();
  } finally {
    await fresh.close();
  }
});

for (const width of [1280, 375]) {
  test(`invalid backups leave a saved quiz intact and allow an immediate retry on Home at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    // Keep interception active across retries, before any keyboard activation.
    const choosers: FileChooser[] = [];
    page.on('filechooser', chooser => choosers.push(chooser));
    const dialogs: string[] = [];
    page.on('dialog', async dialog => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });
    const rejection = await partialQuiz(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Project' }).click(),
    ]);
    const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
    await page.getByRole('button', { name: 'Home' }).click();
    const restore = (text: string) => page.getByLabel('Restore Backup (.json)').setInputFiles({
      name: 'lesson.json', mimeType: 'application/json', buffer: Buffer.from(text),
    });
    const original = page.getByRole('button', { name: `Open ${backup.project.tracks[0].filename}` });
    const changed = { ...backup.project, title: 'Another lesson' };
    const warning = page.getByRole('contentinfo').getByRole('alert');
    const retry = page.getByRole('button', { name: 'Choose another backup file' });
    const chooseAgain = async (text: string) => {
      await expect(retry).toBeFocused();
      const previousRetry = await retry.elementHandle();
      await page.keyboard.press('Enter');
      await expect.poll(() => choosers.length).toBe(1);
      const [chooser] = choosers.splice(0);
      expect(await chooser.element().getAttribute('aria-label')).toBe('Restore Backup (.json)');
      await chooser.setFiles({ name: 'lesson.json', mimeType: 'application/json', buffer: Buffer.from(text) });
      // Identical errors must not pass the next focus check against the old button.
      await previousRetry.waitForElementState('hidden');
    };

    const failures = [
      ['{', 'invalid JSON'],
      ['{}', 'could not recognize'],
      ['{}', 'could not recognize'],
      [JSON.stringify({ ...backup, project: changed, version: 2 }), 'backup version'],
    ];
    for (const [index, [text, reason]] of failures.entries()) {
      if (index === 0) await restore(text);
      else await chooseAgain(text);
      await expect(warning).toContainText(reason);
      await expect(warning).toContainText('Your saved progress is unchanged');
      await expect(retry).toBeFocused();
      await expect(retry).toBeInViewport({ ratio: 1 });
      await expect(warning).toBeInViewport({ ratio: 1 });
      await expect(page.getByLabel('Restore Backup (.json)')).toHaveValue('');
      const message = await warning.innerText();
      expect(message).toContain('Download Project');
      expect(message).toContain('.json');
      expect(message).not.toMatch(/invalid_value|exportedAt|undefined|Zod|invalid_type/);
      await expect(original).toBeVisible();
    }

    await chooseAgain(JSON.stringify(backup));
    const comparison = page.getByRole('dialog');
    await expect(comparison.getByRole('button', { name: 'Keep both' })).toBeFocused();
    await expect(page.locator('#backup-error')).toHaveCount(0);
    await comparison.getByRole('button', { name: 'Cancel' }).click();
    await expect(original).toBeVisible();
    expect(dialogs).toEqual([]);

    await restore(JSON.stringify({ ...backup, project: { ...changed, id: 'another' } }));
    await expect(page.getByRole('heading', { name: changed.title })).toBeVisible();
    await page.reload();
    await original.click();
    await expectPartial(page, rejection);
  });
}

test('restart is cancellable, then clears saved answers, score and review history', async ({ page }) => {
  const rejection = await partialQuiz(page);
  const restart = page.getByRole('button', { name: 'Restart quiz' });
  await restart.click();
  await expect(page.getByRole('dialog', { name: 'Restart this quiz?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expectPartial(page, rejection);

  await restart.click();
  await page.getByRole('button', { name: 'Confirm & Restart' }).click();
  await expect(option(page, 'rain')).toBeEnabled();
  await expect(page.getByText(/Score:\s*0/)).toBeVisible();
  expect(await page.evaluate(() => window.tvPlayer.time)).toBe(0);
  await page.reload();
  await page.locator('main h4').first().click();
  await expect(page.getByRole('combobox')).toHaveValue('expert');
  await option(page, 'rain').click();
  await page.getByRole('button', { name: 'Next Line', exact: true }).click();
  await option(page, 'clouds').click();
  await option(page, 'gather').click();
  await expect(page.getByText(/Words to Revise \(0\)/)).toBeVisible();
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
});

test('restoring an older quiz lets learners cancel, keep both or replace local progress', async ({ page }) => {
  const rejection = await partialQuiz(page);
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Export Project JSON').click(),
  ]);
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  const { project, progress } = backup;
  // Recreate an older file where two short subtitles formed one completed question.
  const [first, phrase] = project.tracks[0].cues;
  const second = { ...phrase, text: 'clouds', normalizedText: 'clouds', endMs: 8000 };
  const third = { ...phrase, id: 'last', index: 2, text: 'gather', normalizedText: 'gather', startMs: 8000 };
  project.tracks[0].cues = [first, second, third];
  backup.exportedAt = '2020-01-01T00:00:00Z';
  backup.progress = {
    ...progress, quizVersion: 3, difficulty: 'intermediate', completedCueIds: [first.id, second.id + '+' + third.id],
    partialAnswer: null, exerciseLockedCueId: null, mistakes: [], score: 20, totalAttempts: 2, correctAnswers: 2,
  };
  const restore = (lesson = project) => page.locator('input[accept=".json"]').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...backup, project: lesson })),
  });
  const cards = page.locator('main h4');
  const dialog = page.getByRole('dialog');
  const results = page.getByText(/Words to Revise \(0\)/);
  await restore({ ...project, id: 'other', title: 'Other lesson' });
  await expect(results).toBeVisible();
  await page.reload();
  await restore();
  await expect(dialog).toContainText(/local.*expert.*blank 2/i);
  await expect(dialog).toContainText(/backup.*intermediate.*complete/i);
  await expect(dialog.getByRole('button', { name: 'Keep both' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.reload();
  await expect(cards).toHaveCount(2);
  await cards.getByText(project.tracks[0].filename, { exact: true }).click();
  await expectPartial(page, rejection);

  await restore();
  await dialog.getByRole('button', { name: 'Keep both' }).click();
  await expect(results).toBeVisible();
  await page.reload();
  await expect(cards).toHaveCount(3);
  await cards.getByText(/restored/i).click();
  await expect(results).toBeVisible();
  await page.reload();
  await cards.getByText(project.tracks[0].filename, { exact: true }).click();
  await expectPartial(page, rejection);

  await restore();
  await dialog.getByRole('button', { name: 'Replace local' }).click();
  await expect(results).toBeVisible();
  await page.reload();
  await expect(cards).toHaveCount(3);
  await expect(cards.getByText('Other lesson')).toBeVisible();
  await cards.getByText(project.tracks[0].filename, { exact: true }).click();
  await expect(page.getByRole('combobox')).toHaveValue('intermediate');
  await expect(results).toBeVisible();
});

test('mobile Home shows and resumes the unfinished blank for the right track', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rejection = await partialQuiz(page);
  await page.reload();
  const resume = page.getByRole('button', { name: /^Continue/ });
  await expect(resume).toBeInViewport();
  await expect(resume).toContainText('rain.csv');
  await expect(resume).toContainText('Multiple Choice');
  await expect(resume).toContainText('Question 2 of 2');
  await expect(resume).toContainText('Blank 2');
  await expect(resume).toContainText('1 to review');
  await expect(page.getByRole('button', { name: /paste link/i })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await resume.click();
  await expectPartial(page, rejection);
});
