import { expect, test, type Page } from '@playwright/test';
import { mockTvPlayer } from './tvPlayer';

async function checkHome(page: Page) {
  await expect(page.getByRole('searchbox')).toBeInViewport();
  await expect(page.getByRole('main')).not.toContainText(/LRCLIB|copyright|\.json/i);
  const footer = page.getByRole('contentinfo');
  await expect(footer).toContainText(/non-commercial/i);
  await expect(footer).toContainText(/copyright/i);
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Docs' }).press('Tab');
  await expect(page.getByRole('button', { name: 'Legal Notice' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Direct Profile Takedown Contact')).toBeVisible();
  await page.getByRole('button', { name: 'I Understand' }).press('Enter');
  await expect(page.getByText('Direct Profile Takedown Contact')).toBeHidden();
}

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`Home keeps song search ahead of legal and backup details at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockTvPlayer(page);
    await page.goto('/');
    await checkHome(page);
    const footer = page.getByRole('contentinfo');
    const restore = footer.getByLabel('Restore Backup (.json)');
    await expect(footer.getByText('Restore Backup', { exact: true })).toBeVisible();
    await expect(footer.getByRole('button', { name: 'Clear saved data' })).toHaveCount(0);

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Videos' }).press('Tab');
    await expect(restore).toBeFocused();
    await restore.press('Enter');
    const file = await chooser;
    expect(await file.element().getAttribute('accept')).toBe('.json');
    await file.setFiles([]);
  });
}
