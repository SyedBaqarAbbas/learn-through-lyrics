import { expect, test, type Page } from '@playwright/test';
import { activeScore, enableNoVideo, finishClip, mockTvPlayer, openTvLesson } from './tvPlayer';

test.use({ viewport: { width: 960, height: 540 } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const question = (page: Page) => page.locator('.exercise .eyebrow').first();
const level = (page: Page) => page.locator('.controls button').last();
const lyrics = 'Start,Duration,Text\n0,6,alpha beta gamma delta\n6,6,clouds';

async function quiz(page: Page, text?: string) {
  await mockTvPlayer(page);
  await openTvLesson(page, text);
  await button(page, 'Quiz').click();
  await expect(page.locator('.choices button').first()).toBeFocused();
}

async function advanceRemote(page: Page) {
  await page.evaluate(() => { window.tvMedia?.('next'); window.tvMedia?.('previous'); });
}

test('offline quiz keeps scoring and answers in view through mistakes and clues', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () {
      this.dispatchEvent(new Event('play'));
    };
  });
  await page.goto('/tv.html');
  await button(page, 'Open lesson').click();
  await button(page, 'Quiz').click();
  const panel = page.locator('.exercise');
  const rule = panel.locator('.scoring-rule');
  async function checkLayout() {
    await expect(rule).toContainText('At zero, mistakes cost no points.');
    await expect(rule).toBeInViewport({ ratio: 1 });
    await expect(panel.locator('.choices button')).toHaveCount(4);
    expect(await panel.evaluate(el => {
      const rows = Array.from(el.querySelectorAll('h2, [data-row], .scoring-rule'),
        row => row.getBoundingClientRect());
      return el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth &&
        rows.every((row, i) => !i || rows[i - 1].bottom <= row.top);
    })).toBe(true);
  }

  await expect(button(page, 'train')).toBeEnabled();
  await checkLayout();
  await button(page, 'spread').click();
  await expect(button(page, 'Show clue')).toBeVisible();
  await checkLayout();
  await button(page, 'train').click();
  await page.locator('audio').dispatchEvent('ended');
  await expect(question(page)).toContainText('Question 2/6');
  await button(page, 'beside').click();
  await expect(button(page, 'Show clue')).toBeVisible();
  await checkLayout();
  await button(page, 'Show clue').click();
  await expect(panel.getByRole('note')).toBeInViewport({ ratio: 1 });
  await checkLayout();
});

test('every blank is locked during playback, after a miss and at the automatic pause', async ({ page }) => {
  await quiz(page, lyrics);
  for (let i = 0; i < 3; i++) await level(page).click();
  await expect(button(page, 'Next line')).toBeDisabled();
  await expect(button(page, 'Previous line')).toBeDisabled();
  await advanceRemote(page);
  await expect(question(page)).toHaveText('Question 1/2 · Blank 1/4');
  await button(page, 'beta').click();
  await advanceRemote(page);
  await expect(button(page, 'beta')).toBeDisabled();
  await expect(page.locator('.choices button:focus')).toBeEnabled();
  await button(page, 'Replay').click();
  await expect(button(page, 'beta')).toBeDisabled();
  await button(page, 'alpha').click();
  await expect(button(page, 'Pause')).toBeVisible();
  await advanceRemote(page);
  await expect(question(page)).toHaveText('Question 1/2 · Blank 2/4');
  await finishClip(page);
  await expect(button(page, 'Play')).toBeVisible();
  await advanceRemote(page);
  await expect(question(page)).toHaveText('Question 1/2 · Blank 2/4');
  for (const w of ['beta', 'gamma', 'delta']) await button(page, w).click();
  await expect(question(page)).toHaveText('Question 2/2 · Blank 1/1');
  await advanceRemote(page);
  await expect(question(page)).toHaveText('Question 2/2 · Blank 1/1');
  await expect(activeScore(page, 10)).toBeVisible();
});

test('rapid OK cannot submit another answer or restart a completed round', async ({ page }) => {
  await quiz(page);
  for (const [i, word] of ['rain', 'clouds'].entries()) {
    await expect(question(page)).toContainText('Question ' + (i + 1) + '/2');
    await button(page, word).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toHaveText('Correct!');
    await page.waitForTimeout(550);
    await expect(question(page)).toContainText('Question ' + (i + 1) + '/2');
    await finishClip(page);
  }
  await expect(page.locator('.summary dd')).toHaveText(['20', '100%', '2 / 2', '0']);
  await expect(page.getByRole('button', { name: /missed word|Replay phrase/ })).toHaveCount(0);
  await expect(button(page, 'Practice again · All 2 questions')).toBeFocused();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(question(page)).toContainText('Question 1/2');
});

test('returning from other modes or a reload restores the exact question and rejected answers', async ({ page }) => {
  await quiz(page, lyrics);
  for (let i = 0; i < 3; i++) await level(page).click();
  await button(page, 'alpha').click();
  await button(page, 'gamma').click();
  await button(page, 'Watch').click();
  await button(page, 'Next line').click();
  await expect(page.getByText('Line 2 of 2')).toBeVisible();
  await button(page, 'Type').click();
  await expect(question(page)).toHaveText('Question 1/2 · Blank 1/1');
  await expect(activeScore(page, 0)).toBeVisible();
  await button(page, 'Quiz').click();
  for (let i = 0; i < 2; i++) {
    await expect(question(page)).toHaveText('Question 1/2 · Blank 2/4');
    await expect(button(page, 'gamma')).toBeDisabled();
    await expect(activeScore(page, 0)).toBeVisible();
    if (i === 0) {
      await page.reload();
      await page.locator('.project').click();
    }
  }
  await button(page, 'beta').click();
  await expect(activeScore(page, 0)).toBeVisible();
});

test('finishing Type never completes Quiz, even after closing the lesson', async ({ page }) => {
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,6,rain');
  await button(page, 'Quiz').click();
  await expect(page.getByPlaceholder('Missing word')).toBeFocused();
  await button(page, 'Type').click();
  await finishClip(page);
  const input = page.getByPlaceholder('Missing word');
  await input.fill('rain');
  await input.press('Enter');
  await expect(page.locator('.summary')).toBeVisible();
  await button(page, 'Done').click();
  await page.locator('.project').click();
  await expect(page.locator('.summary')).toBeVisible();
  await button(page, 'Quiz').click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(button(page, 'rain')).toHaveCount(0);
  await expect(activeScore(page, 0)).toBeVisible();
  await button(page, 'Type').click();
  await expect(page.locator('.summary')).toBeVisible();
});

test('difficulty changes require confirmation after an attempt, Back and Cancel keep progress', async ({ page }) => {
  await quiz(page);
  await button(page, 'rain').click();
  await finishClip(page);
  await expect(question(page)).toContainText('Question 2/2');
  for (const key of ['Escape', 'Enter']) {
    await level(page).click();
    await expect(button(page, 'Cancel')).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(level(page)).toBeFocused();
    await expect(question(page)).toContainText('Question 2/2');
    await expect(activeScore(page, 10)).toBeVisible();
  }
  await level(page).click();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Next round')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Restart round')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(level(page)).toHaveText('intermediate');
  await expect(question(page)).toContainText('Question 1/2');
  await expect(activeScore(page, 0)).toBeVisible();
});

test('Quiz keeps a missed blank across Type and relaunch, then uses the selected level', async ({ page }) => {
  await quiz(page, 'Start,Duration,Text\n0,6,rain\n6,6,clouds\n12,6,one two three four five six seven eight');
  await button(page, 'rain').click();
  await finishClip(page);
  await expect(question(page)).toContainText('Question 2/3');
  const wrong = page.locator('.choices button').filter({ hasNotText: /^clouds$/ }).first();
  const rejected = await wrong.innerText();
  await wrong.click();
  await button(page, 'clouds').press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Type')).toBeFocused();
  await expect(page.getByText('Quiz saved · Q2/3 · 8 pts')).toBeVisible();
  await expect(page.getByText('Type new · Q1/3 · 0 pts')).toBeVisible();
  await expect(activeScore(page, 8)).toBeVisible();
  await level(page).click();
  await expect(page.getByRole('dialog', { name: 'Switch Quiz to Intermediate?' })).toBeVisible();
  await expect(button(page, 'Cancel')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(button(page, 'Next question')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(level(page)).toBeFocused();
  await button(page, 'Type').click();
  await expect(page.getByText('Quiz and Type save progress and levels separately.')).toBeVisible();
  await expect(question(page)).toContainText('Question 1/3');
  await expect(activeScore(page, 0)).toBeVisible();
  const input = page.getByPlaceholder('Missing word');
  await input.fill('snow');
  await input.press('Enter');
  await level(page).click();
  await expect(page.getByRole('dialog', { name: 'Switch Type to Intermediate?' })).toBeVisible();
  await button(page, 'Next question').click();
  await expect(input).toHaveValue('snow');
  await input.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(button(page, 'Quiz')).toBeFocused();
  await expect(page.getByText('Quiz saved · Q2/3 · 8 pts')).toBeVisible();
  await expect(page.getByText('Type saved · Q1/3 · 0 pts')).toBeVisible();
  await page.keyboard.press('Enter');
  for (const reload of [false, true]) {
    if (reload) {
      await page.reload();
      await page.locator('.project').click();
    }
    await expect(question(page)).toContainText('Question 2/3');
    await expect(level(page)).toHaveText('beginner');
    await expect(page.getByText('Quiz · intermediate starts next question')).toBeVisible();
    await expect(button(page, rejected)).toBeDisabled();
    await expect(activeScore(page, 8)).toBeVisible();
  }
  await button(page, 'clouds').click();
  await finishClip(page);
  await expect(question(page)).toHaveText('Question 3/3 · Blank 1/2');
  await expect(level(page)).toHaveText('intermediate');
  await expect(activeScore(page, 18)).toBeVisible();
});

test('early video end replays the current question instead of returning to zero', async ({ page }) => {
  await quiz(page);
  await button(page, 'rain').click();
  await finishClip(page);
  await expect(question(page)).toContainText('Question 2/2');
  await page.evaluate(() => { window.tvPlayer.duration = 10; window.tvPlayer.time = 10; window.tvPlayer.signal(0); });
  await button(page, 'Play').click();
  await expect.poll(() => page.evaluate(() => window.tvPlayer.time)).toBe(6);
  await expect(question(page)).toContainText('Question 2/2');
});

test('simultaneous cues start in order and resume on the correct unfinished ID', async ({ page }) => {
  await quiz(page, 'Start,Duration,Text\n0,6,rain\n0,6,clouds');
  await expect(question(page)).toContainText('Question 1/2');
  await button(page, 'rain').click();
  await finishClip(page);
  await expect(question(page)).toContainText('Question 2/2');
  await page.reload();
  await page.locator('.project').click();
  await expect(question(page)).toContainText('Question 2/2');
  await expect(activeScore(page, 10)).toBeVisible();
});

test('untagged TV quiz grades each word and keeps the next short cue separate', async ({ page }) => {
  await quiz(page, 'Start,Duration,Text\n0,6,今天，明天！\n6,0.3,好');
  for (let i = 0; i < 3; i++) await level(page).click();
  await expect(question(page)).toHaveText('Question 1/2 · Blank 1/2');
  await expect(page.locator('.exercise h2')).toHaveText('____，____！');
  await button(page, '今天').click();
  await expect(question(page)).toHaveText('Question 1/2 · Blank 2/2');
  await expect(page.locator('.exercise h2')).toHaveText('今天，____！');
  await expect(button(page, '明天')).toBeEnabled();
});

test('legacy Expert progress resumes after a caption with a standalone comma', async ({ page }) => {
  await quiz(page, 'Start,Duration,Text\n0,3,今天 ， 阳光\n3,3,明天 很好');
  await button(page, 'Library').click();
  await expect(page.locator('.project')).toBeVisible();

  // Recreate the old merged question using the IDs assigned during import.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('LTL_Database_v1');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['projects', 'progress'], 'readwrite');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
      const projects = tx.objectStore('projects').getAll();
      projects.onsuccess = () => {
        const [project] = projects.result;
        const progress = tx.objectStore('progress');
        const read = progress.get(project.id);
        read.onsuccess = () => {
          const saved = read.result;
          delete saved.quizVersion;
          const round = saved.rounds['multiple-choice'];
          delete round.autoSegment;
          const [first, second] = project.tracks[0].cues;
          Object.assign(round, { difficulty: 'expert', activeId: first.id + '+' + second.id,
            blank: 2, targets: [0, 1, 2, 3], mistakes: [
              { cueId: first.id + '+' + second.id, cueText: '今天 阳光 明天 很好',
                targetWord: '今天', wordIndex: 0, incorrectOptions: ['昨天'] },
            ] });
          progress.put(saved);
        };
      };
    };
  }));

  await page.locator('.project').click();
  await expect(question(page)).toHaveText('Question 2/2 · Blank 1/2');
  await button(page, '明天').click();
  await expect(question(page)).toHaveText('Question 2/2 · Blank 2/2');
  await expect(button(page, '很好')).toBeEnabled();
  await page.context().setOffline(true);
  await button(page, '很好').click();
  await finishClip(page);
  await expect(button(page, 'Retry 1 missed word')).toBeVisible();
  await button(page, 'Done').click();
  const project = page.locator('.project');
  await expect(project).toContainText('1 to review');
  await project.focus();
  await page.keyboard.press('Enter');
  await button(page, 'Retry 1 missed word').click();
  await button(page, '今天').click();
  await finishClip(page);
  await expect(page.getByRole('heading', { name: 'Review complete' })).toBeVisible();
  await button(page, 'Done').click();
  await expect(project).toContainText('0 to review');
});

test('offline single-character Quiz requires typing and keeps Check in reach above the keyboard', async ({ page }) => {
  await enableNoVideo(page);
  await page.route('https://**/*', route => route.abort());
  await mockTvPlayer(page);
  await openTvLesson(page, 'Start,Duration,Text\n0,1,A');
  await button(page, 'No video').click();
  await button(page, 'Quiz').click();
  const input = page.getByPlaceholder('Missing word');
  await expect(input).toBeFocused();
  await expect(button(page, 'Letters')).toBeDisabled();
  await expect(button(page, 'Hint')).toBeDisabled();
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.keyboard.press('1');
  await expect(input).toHaveValue('1');
  await expect(activeScore(page, 0)).toBeVisible();
  const check = button(page, 'Check');
  for (const item of [page.locator('.exercise strong'), input, check]) {
    await expect(item).toBeInViewport({ ratio: 1 });
  }
  await input.fill('a');
  await page.keyboard.press('ArrowRight');
  await expect(check).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.result dd')).toHaveText(['10', '100%', '1 / 1', '0']);
  await expect(page.getByText('Typing practice', { exact: true })).toBeVisible();
});
