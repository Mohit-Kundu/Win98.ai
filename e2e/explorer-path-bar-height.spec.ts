import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { freshDesktop } from './helpers';

// Bug condition exploration: the Explorer path bar must keep its height when switching display -> edit.
// **Validates: Requirements 1.1, 1.2, 2.1, 2.2**

interface Box {
  top: number;
  bottom: number;
  height: number;
  left: number;
  width: number;
}

/** Measures the path bar (div or input), the toolbar, and every toolbar child. */
function measure(toolbar: Locator) {
  return toolbar.evaluate((tb) => {
    const r = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, height: b.height, left: b.left, width: b.width };
    };
    const bar = tb.querySelector('.explorer-path');
    if (!bar) throw new Error('path bar not found');
    return {
      bar: r(bar),
      toolbar: r(tb),
      children: Array.from(tb.children).map((c) => ({ cls: c.className, ...r(c) })),
    };
  });
}

const FOLDERS: Array<string | null> = [null, 'My Documents', 'My Pictures']; // null = root C:\ (single segment)

for (const folder of FOLDERS) {
  test(`path bar keeps height when entering edit mode (${folder ?? 'C:\\'})`, async ({ page }) => {
    await freshDesktop(page);
    await page.locator('.desktop-icon', { hasText: 'File Explorer' }).dblclick();
    const explorer = page.getByRole('dialog', { name: 'File Explorer', exact: true });
    await expect(explorer).toBeVisible();

    if (folder) {
      await explorer.getByRole('tree', { name: 'Folders' }).getByRole('button', { name: folder, exact: true }).click();
      await expect(explorer.getByLabel('Current folder')).toContainText(folder);
    }

    const toolbar = explorer.locator('.explorer-toolbar');
    const display = explorer.getByLabel('Current folder');
    await expect(display).toBeVisible();
    const before = await measure(toolbar);

    // Click empty area of the bar (right side, past the last segment).
    // Click the bar's own padding (not a segment button) so the click is on the empty area.
    await display.click({ position: { x: 2, y: 2 } });
    await expect(explorer.getByRole('textbox', { name: 'Address' })).toBeVisible();
    const after = await measure(toolbar);

    const report = JSON.stringify({ folder, before: before.bar, after: after.bar }, null, 1);
    const eq = (a: Box, b: Box) => Math.abs(a.height - b.height) <= 0.5 && Math.abs(a.top - b.top) <= 0.5 && Math.abs(a.bottom - b.bottom) <= 0.5;

    expect(eq(after.bar, before.bar), `path bar box changed:\n${report}`).toBe(true);
    expect(after.toolbar.height, 'toolbar height changed').toBeCloseTo(before.toolbar.height, 0);
    before.children.forEach((c, i) => {
      if (c.cls.includes('explorer-path')) return;
      expect(after.children[i]!.left, `neighbor ${i} (${c.cls}) moved`).toBeCloseTo(c.left, 0);
      expect(after.children[i]!.top, `neighbor ${i} (${c.cls}) moved`).toBeCloseTo(c.top, 0);
    });
  });
}

// ---------------------------------------------------------------------------
// Preservation (Property 2): behavior outside the display -> edit switch.
// Observed on unfixed code; must keep passing after the fix.
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**
// ---------------------------------------------------------------------------

async function openExplorer(page: import('@playwright/test').Page) {
  await freshDesktop(page);
  await page.locator('.desktop-icon', { hasText: 'File Explorer' }).dblclick();
  const explorer = page.getByRole('dialog', { name: 'File Explorer', exact: true });
  await expect(explorer).toBeVisible();
  return explorer;
}

test.describe('path bar preservation', () => {
  test('display-mode bar keeps its recorded padding and box styling (3.7)', async ({ page }) => {
    const explorer = await openExplorer(page);
    const display = explorer.getByLabel('Current folder');
    await expect(display).toBeVisible();
    const s = await display.evaluate((el) => {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      return {
        padding: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft],
        display: cs.display,
        alignItems: cs.alignItems,
        boxSizing: cs.boxSizing,
        background: cs.backgroundColor,
        boxShadow: cs.boxShadow,
        height: b.height,
        width: b.width,
        toolbarWidth: el.parentElement!.getBoundingClientRect().width,
      };
    });
    expect(s.padding).toEqual(['2px', '4px', '2px', '4px']);
    expect(s.display).toBe('flex');
    expect(s.alignItems).toBe('center');
    expect(s.boxSizing).toBe('border-box');
    expect(s.background).toBe('rgb(255, 255, 255)');
    expect(s.boxShadow).toContain('inset');
    // Height is content-driven on the flex row; it must be a plausible bar height (recorded value in report).
    expect(s.height).toBe(28); // recorded on unfixed code (root C:\ bar in the default window)
    // Width is a flex share of the toolbar and must stay between its min-width and the toolbar width.
    expect(s.width).toBeGreaterThanOrEqual(40);
    expect(s.width).toBeLessThan(s.toolbarWidth);
    console.log('display-mode bar:', JSON.stringify(s));
  });

  for (const folder of ['My Documents', 'My Pictures']) {
    test(`segment click navigates without edit mode; empty click selects the path (${folder})`, async ({ page }) => {
      const explorer = await openExplorer(page);
      await explorer.getByRole('tree', { name: 'Folders' }).getByRole('button', { name: folder, exact: true }).click();
      const display = explorer.getByLabel('Current folder');
      await expect(display).toContainText(folder);

      // Empty-area click enters edit mode with the whole path selected (3.2).
      await display.click({ position: { x: 2, y: 2 } });
      const input = explorer.getByRole('textbox', { name: 'Address' });
      await expect(input).toBeVisible();
      await expect(input).toHaveValue(`C:\\${folder}`);
      const sel = await input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]);
      expect(sel).toEqual([0, `C:\\${folder}`.length]);

      // Esc cancels without navigating (3.4).
      await input.press('Escape');
      await expect(explorer.getByRole('textbox', { name: 'Address' })).toHaveCount(0);
      await expect(display).toContainText(folder);

      // Segment click on the root segment navigates to C:\ and stays in display mode (3.1).
      await display.getByRole('button', { name: 'C:', exact: true }).click();
      await expect(explorer.getByRole('textbox', { name: 'Address' })).toHaveCount(0);
      await expect(display).not.toContainText(folder);
    });
  }

  test('Enter navigates to a typed path; an invalid path shows an error and stays put (3.3, 3.5)', async ({ page }) => {
    const explorer = await openExplorer(page);
    const display = explorer.getByLabel('Current folder');
    await display.click({ position: { x: 2, y: 2 } });
    const input = explorer.getByRole('textbox', { name: 'Address' });
    await input.fill('C:\\My Documents');
    await input.press('Enter');
    await expect(explorer.getByRole('textbox', { name: 'Address' })).toHaveCount(0);
    await expect(display).toContainText('My Documents');

    await display.click({ position: { x: 2, y: 2 } });
    await explorer.getByRole('textbox', { name: 'Address' }).fill('C:\\Nope\\Missing');
    await explorer.getByRole('textbox', { name: 'Address' }).press('Enter');
    await expect(page.getByText(/Nope/).first()).toBeVisible();
    await expect(display).toContainText('My Documents');
  });

  test('navigating through the path bar clears an active search (3.6)', async ({ page }) => {
    const explorer = await openExplorer(page);
    await explorer.getByRole('searchbox', { name: 'Search query' }).fill('document');
    await explorer.getByRole('button', { name: 'Search', exact: true }).click();
    const clear = explorer.getByRole('button', { name: 'Clear', exact: true });
    await expect(clear).toBeVisible();
    await explorer.getByLabel('Current folder').getByRole('button', { name: 'C:', exact: true }).click();
    await expect(clear).toHaveCount(0);
  });
});
