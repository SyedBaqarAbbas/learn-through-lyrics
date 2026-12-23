import { test, expect } from '@playwright/test';

test.describe('LTL Learning Through Lyrics End-to-End Flow', () => {
  test('complete learning workflow: url input -> srt import -> watch mode -> multiple choice -> reload persistence', async ({ page }) => {
    // 1. Open LTL
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Master Any Language/i })).toBeVisible();

    // 2. Paste YouTube URL
    const urlInput = page.getByPlaceholder(/paste a public youtube video url/i);
    await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await page.getByRole('button', { name: /start learning/i }).click();

    // 3. Import subtitles panel displayed
    await expect(page.getByText(/import subtitles for learning/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /open downloader/i })).toBeVisible();

    // 4. Upload test SRT file
    // Start at the paused playhead and keep the first cue long enough for a single blank.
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

    // 7. Submit an answer
    const option1Btn = page.locator('.grid button').first();
    await expect(option1Btn).toBeVisible();
    await option1Btn.click();

    // 8. Click Replay Line
    await page.getByRole('button', { name: /replay/i }).first().click();

    // 9. Reload page and verify saved project persistence
    await page.reload();

    // 10. Should show recent saved project list on home view
    await expect(page.getByText(/recent saved projects/i)).toBeVisible();
    const projectCard = page.getByText(/YouTube Video/i).first();
    await expect(projectCard).toBeVisible();

    // 11. Resume saved project
    await projectCard.click();
    await expect(page.getByText(/synchronized subtitles/i)).toBeVisible();
  });
});
