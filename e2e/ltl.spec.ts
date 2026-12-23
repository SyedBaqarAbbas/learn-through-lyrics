import { test, expect } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

test.describe('LTL Learning Through Lyrics End-to-End Flow', () => {
  test('complete learning workflow: url input -> srt import -> watch mode -> multiple choice -> reload persistence', async ({ page }) => {
    // 1. Open LTL
    await mockTvPlayer(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Master Any Language/i })).toBeVisible();

    // 2. Paste YouTube URL
    await page.getByRole('button', { name: 'Paste link' }).click();
    const urlInput = page.getByPlaceholder(/paste a public youtube video url/i);
    await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await page.getByRole('button', { name: /upload subtitles/i }).click();

    // 3. Import subtitles panel displayed
    await expect(page.getByText(/import subtitles for learning/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /open downloader/i })).toBeVisible();

    // 4. Start at zero with an unmerged cue so a quiz is available before playback.
    const srtContent = `1
00:00:00,000 --> 00:00:05,000
First test line of song

2
00:00:05,000 --> 00:00:09,000
Second test line of lyrics`;

    const fileInput = page.locator('input[type="file"][accept*=".srt"]');
    await fileInput.setInputFiles({
      name: 'test-song.srt',
      mimeType: 'text/plain',
      buffer: Buffer.from(srtContent),
    });

    // 5. Enters Learning Workspace in Watch mode
    await expect(page.getByText(/First test line of song/i).first()).toBeVisible();

    // 6. Switch to Multiple-Choice Mode
    await page.getByRole('button', { name: /multiple choice/i }).click();
    await expect(page.getByText(/select an option to proceed/i)).toBeVisible();

    // 7. Play the first line and submit an answer
    const option1Btn = page.getByRole('button', { name: /^1 / });
    await expect(option1Btn).toBeVisible();
    await page.getByRole('button', { name: 'Play first line' }).click();
    await expect.poll(() => page.evaluate(() => window.tvPlayer.getPlayerState())).toBe(1);
    await option1Btn.click();

    // 8. Click Replay Line
    await page.getByRole('button', { name: /^Replay Line/ }).click();

    // 9. Reload page and verify saved project persistence
    await page.reload();

    // 10. Should show recent saved project list on home view
    await expect(page.getByText(/recent lessons/i)).toBeVisible();
    const projectCard = page.getByRole('heading', { name: 'YouTube Video (dQw4w9WgXcQ)' });
    await expect(projectCard).toBeVisible();

    // 11. Resume saved project
    await projectCard.click();
    await expect(page.getByText(/synchronized subtitles/i)).toBeVisible();
  });
});
