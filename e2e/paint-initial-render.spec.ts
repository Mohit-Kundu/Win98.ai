import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { freshDesktop } from './helpers';

// Bug condition exploration: paint-cursor-disappears-near-toolbox.
// Expected to FAIL on unfixed code for the no-interaction cases (lower canvas is transparent until first render).
// Validates: Requirements 1.1, 1.2, 2.1, 2.2

const WHITE = [255, 255, 255, 255];

async function openPaint(page: Page): Promise<void> {
  await freshDesktop(page);
  await page.locator('.desktop-icon', { hasText: 'Paint' }).dblclick();
  await expect(page.locator('.paint canvas.upper-canvas')).toBeVisible();
}

function lowerPixel(page: Page, x: number, y: number): Promise<number[]> {
  return page.locator('.paint canvas.lower-canvas').evaluate((el, [px, py]) => {
    const ctx = (el as HTMLCanvasElement).getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    return Array.from(ctx.getImageData(px, py, 1, 1).data);
  }, [x, y] as [number, number]);
}

test('lower canvas is white at (10,10) before any interaction', async ({ page }) => {
  await openPaint(page);
  expect(await lowerPixel(page, 10, 10)).toEqual(WHITE);
});

test('lower canvas is white at (320,240) before any interaction', async ({ page }) => {
  await openPaint(page);
  expect(await lowerPixel(page, 320, 240)).toEqual(WHITE);
});

test('lower canvas is white after one click on the canvas', async ({ page }) => {
  await openPaint(page);
  const box = (await page.locator('.paint canvas.upper-canvas').boundingBox())!;
  await page.mouse.click(box.x + 100, box.y + 100);
  expect(await lowerPixel(page, 10, 10)).toEqual(WHITE);
});
