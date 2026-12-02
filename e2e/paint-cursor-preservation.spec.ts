import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import fc from 'fast-check';
import { clickCanvas, drawLine, expectCanvasDrawn, expectPixel, freshDesktop } from './helpers';

// Preservation: paint-cursor-disappears-near-toolbox. Must PASS on unfixed and fixed code.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4

const toolButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openPaint(page: Page): Promise<void> {
  await freshDesktop(page);
  await page.locator('.desktop-icon', { hasText: 'Paint' }).dblclick();
  await expect(page.locator('.paint canvas.upper-canvas')).toBeVisible();
}

const cursorAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]: [number, number]) => {
      const el = document.elementFromPoint(px, py);
      return el ? { cls: el.getAttribute('class') ?? '', cursor: getComputedStyle(el).cursor } : null;
    },
    [x, y],
  );

const TOOLS: Array<[string, string]> = [
  ['Pencil', 'crosshair'],
  ['Brush', 'crosshair'],
  ['Eraser', 'crosshair'],
  ['Line', 'crosshair'],
  ['Rectangle', 'crosshair'],
  ['Ellipse', 'crosshair'],
  ['Fill', 'cell'],
];

test('Property: over .upper-canvas the cursor is the tool cursor for random tools and canvas points (3.1)', async ({
  page,
}) => {
  await openPaint(page);
  const box = (await page.locator('.paint-surface .upper-canvas').boundingBox())!;
  // Restrict to the visible part of the canvas (the surface scrolls).
  const surface = (await page.locator('.paint-surface').boundingBox())!;
  const minX = Math.ceil(Math.max(box.x, surface.x) + 4);
  const maxX = Math.floor(Math.min(box.x + box.width, surface.x + surface.width - 20) - 4);
  const minY = Math.ceil(Math.max(box.y, surface.y) + 4);
  const maxY = Math.floor(Math.min(box.y + box.height, surface.y + surface.height - 20) - 4);

  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom(...TOOLS),
      fc.array(fc.tuple(fc.integer({ min: minX, max: maxX }), fc.integer({ min: minY, max: maxY })), {
        minLength: 1,
        maxLength: 3,
      }),
      async ([tool, expected], points) => {
        await toolButton(page, tool).click();
        for (const [x, y] of points) {
          await page.mouse.move(x, y);
          const r = await cursorAt(page, x, y);
          expect(r?.cls).toContain('upper-canvas');
          expect(r?.cursor, `${tool} at ${x},${y}`).toBe(expected);
        }
      },
    ),
    { numRuns: 12 },
  );
});

test('Property: .paint and descendants compute wait while AI generation runs (3.2)', async ({ page }) => {
  await openPaint(page);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/generate-image', async (route) => {
    await gate;
    await route.continue();
  });
  const paint = page.getByRole('dialog', { name: 'Paint', exact: true });
  await paint.getByRole('button', { name: 'Generate...' }).click();
  const ai = paint.getByRole('dialog', { name: 'Generate' });
  await ai.getByRole('textbox').fill('a red apple');
  await ai.getByRole('button', { name: 'Generate' }).click();
  await expect(page.locator('.paint.ai-busy')).toBeVisible();

  try {
    const bad = await page.evaluate(() => {
      const root = document.querySelector('.paint') as HTMLElement;
      const out: string[] = [];
      for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
        const c = getComputedStyle(el).cursor;
        if (c !== 'wait') out.push(`${el.tagName}.${el.getAttribute('class')} ${c}`);
      }
      return out;
    });
    expect(bad).toEqual([]);

    // Random points over the Paint body hit elements with the wait cursor.
    const b = (await page.locator('.paint').boundingBox())!;
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: Math.floor(b.width) - 2 }),
        fc.integer({ min: 2, max: Math.floor(b.height) - 2 }),
        async (dx, dy) => {
          const r = await cursorAt(page, Math.round(b.x + dx), Math.round(b.y + dy));
          if (r && r.cls !== '' && (await page.evaluate(([x, y]: [number, number]) => !!document.elementFromPoint(x, y)?.closest('.paint'), [Math.round(b.x + dx), Math.round(b.y + dy)]))) {
            expect(r.cursor).toBe('wait');
          }
        },
      ),
      { numRuns: 25 },
    );
  } finally {
    release();
  }
  await expect(page.locator('.paint.ai-busy')).toHaveCount(0);
});

test('Rnd left resize handle keeps a resize cursor (3.3)', async ({ page }) => {
  await openPaint(page);
  const win = page.locator('[data-testid^="window-"]').first();
  const box = (await win.boundingBox())!;
  const y = Math.round(box.y + box.height / 2);
  await page.mouse.move(box.x + 1, y);
  const r = await cursorAt(page, Math.round(box.x + 1), y);
  expect(r?.cursor).toMatch(/^(w-resize|ew-resize|col-resize)$/);
});

test('Regression: tool selection, brush size, palette and drawing still work (3.4)', async ({ page }) => {
  await openPaint(page);
  const canvas = page.locator('canvas.lower-canvas');
  await toolButton(page, 'Brush').click();
  await expect(toolButton(page, 'Brush')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: '#ff0000' }).click();
  await expect(page.getByRole('radio', { name: '#ff0000' })).toHaveAttribute('aria-checked', 'true');
  await page.locator('select[aria-label="Brush size"]').selectOption('20');
  await drawLine(page, canvas, { x: 20, y: 40 }, { x: 160, y: 40 });
  await expectCanvasDrawn(canvas, 50);
  await expectPixel(canvas, 90, 40, [255, 0, 0], 40);
  // Fill tool still fills.
  await toolButton(page, 'Fill').click();
  await page.getByRole('radio', { name: '#0000ff' }).click();
  await clickCanvas(page, canvas, { x: 100, y: 120 });
  await expectPixel(canvas, 100, 120, [0, 0, 255], 40);
});
