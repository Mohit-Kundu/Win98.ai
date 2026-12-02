import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { freshDesktop } from './helpers';

// Bug condition exploration: paint-cursor-disappears-near-toolbox (Requirements 1.1, 1.2, 2.1, 2.2).
// Expected to FAIL on unfixed code; failure confirms the bug. Validates: Requirements 1.1, 1.2, 2.1, 2.2

const win = (page: Page) => page.locator('[data-testid^="window-"]').first();
const toolButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function openPaint(page: Page): Promise<void> {
  await freshDesktop(page);
  await page.locator('.desktop-icon', { hasText: 'Paint' }).dblclick();
  await expect(page.locator('.paint canvas.upper-canvas')).toBeVisible();
}

interface Sample {
  x: number;
  cls: string;
  cursor: string;
}

/** Moves the mouse along a horizontal line, 1px per step, and records the element and computed cursor at each point. */
async function scan(page: Page, y: number, x0: number, x1: number): Promise<Sample[]> {
  const out: Sample[] = [];
  const dir = x1 >= x0 ? 1 : -1;
  for (let x = x0; x !== x1 + dir; x += dir) {
    await page.mouse.move(x, y);
    out.push(
      await page.evaluate(
        ([px, py]: [number, number]) => {
          const el = document.elementFromPoint(px, py);
          if (!el) return { x: px, cls: '(none)', cursor: 'no-element' };
          const cls = `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').trim().split(/\s+/).join('.')}`;
          return { x: px, cls, cursor: getComputedStyle(el).cursor };
        },
        [x, y],
      ),
    );
  }
  return out;
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const r = (sel: string) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom };
    };
    const surface = document.querySelector('.paint-surface') as HTMLElement;
    const cs = getComputedStyle(surface);
    const sb = surface.getBoundingClientRect();
    const content = {
      left: sb.left + surface.clientLeft + parseFloat(cs.paddingLeft),
      top: sb.top + surface.clientTop + parseFloat(cs.paddingTop),
    };
    return {
      tools: r('.paint-tools'),
      surface: r('.paint-surface'),
      container: r('.paint-surface .canvas-container'),
      upper: r('.paint-surface .upper-canvas'),
      content,
    };
  });
}

for (const [tool, toolCursor] of [
  ['Pencil', 'crosshair'],
  ['Fill', 'cell'],
] as const) {
  test(`cursor is default over toolbox/surface chrome and switches to ${toolCursor} at the canvas edge (${tool})`, async ({
    page,
  }) => {
    await openPaint(page);
    await toolButton(page, tool).click();
    const g = await geometry(page);
    expect(g.tools && g.upper).toBeTruthy();
    const y = Math.round(g.tools!.y + g.tools!.h / 2);
    const edge = Math.round(g.upper!.x);
    const startX = Math.round(g.tools!.x + g.tools!.w / 2);
    // Visit the canvas first so Fabric has written its tool cursor (the stale-cursor scenario).
    await page.mouse.move(edge + 20, y);
    const samples = await scan(page, y, startX, edge + 4);

    const bad: string[] = [];
    for (const s of samples) {
      const overUpper = s.cls.includes('upper-canvas');
      if (s.cursor === 'none') bad.push(`x=${s.x} ${s.cls} cursor=none`);
      else if (!overUpper && s.cursor !== 'default' && !s.cls.includes('react-draggable')) {
        // Non-canvas chrome must show the arrow. Rnd handles are checked in a separate test.
        if (!/resize/.test(s.cursor)) bad.push(`x=${s.x} ${s.cls} cursor=${s.cursor} (expected default)`);
      } else if (overUpper && s.cursor !== toolCursor) {
        bad.push(`x=${s.x} ${s.cls} cursor=${s.cursor} (expected ${toolCursor})`);
      }
    }
    // Exact switch: last non-upper point is default, first upper point is the tool cursor.
    const firstUpper = samples.find((s) => s.cls.includes('upper-canvas'));
    expect(firstUpper, 'upper-canvas reached').toBeTruthy();
    if (firstUpper && Math.abs(firstUpper.x - g.upper!.x) > 1) {
      bad.push(`upper-canvas first hit at x=${firstUpper.x}, left edge is ${g.upper!.x}`);
    }
    const before = samples.filter((s) => s.x < (firstUpper?.x ?? edge)).at(-1);
    if (before && before.cursor !== 'default') bad.push(`pixel before canvas edge x=${before.x} ${before.cls} cursor=${before.cursor}`);

    expect(bad, `Counterexamples:\n${bad.join('\n')}`).toEqual([]);
  });
}

test('canvas-container and upper-canvas boxes are equal and inside the surface content box', async ({ page }) => {
  await openPaint(page);
  const g = await geometry(page);
  const c = g.container!;
  const u = g.upper!;
  const eq = (a: number, b: number) => Math.abs(a - b) < 0.5;
  expect(
    eq(c.x, u.x) && eq(c.y, u.y) && eq(c.w, u.w) && eq(c.h, u.h),
    `container ${JSON.stringify(c)} vs upper ${JSON.stringify(u)}`,
  ).toBe(true);
  expect(c.x, 'container left inside surface content box').toBeGreaterThanOrEqual(g.content.left - 0.5);
  expect(c.y, 'container top inside surface content box').toBeGreaterThanOrEqual(g.content.top - 0.5);
});

test('within 5px of the window left edge the cursor is never none (Rnd w-resize expected)', async ({ page }) => {
  await openPaint(page);
  const box = (await win(page).boundingBox())!;
  const g = await geometry(page);
  const y = Math.round(g.tools!.y + g.tools!.h / 2);
  const samples = await scan(page, y, Math.round(box.x) - 2, Math.round(box.x) + 5);
  const bad = samples
    .filter((s) => s.cursor === 'none' || (s.x >= box.x && s.x < box.x + 5 && !/^(w-resize|ew-resize|col-resize)$/.test(s.cursor)))
    .map((s) => `x=${s.x} ${s.cls} cursor=${s.cursor}`);
  expect(bad, `Counterexamples:\n${bad.join('\n')}`).toEqual([]);
});
