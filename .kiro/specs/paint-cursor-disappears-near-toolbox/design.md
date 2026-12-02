# Paint Cursor Invisible Before First Click Bugfix Design

## Overview

On a freshly opened Paint window the mouse cursor is invisible over the canvas until the first click. The cause was confirmed with Playwright. The mount effect in `src/apps/paint/Paint.tsx` (~line 382) constructs `new Canvas(el, { backgroundColor: '#ffffff', ... })`, assigns `canvasRef` and `historyRef`, and never requests a render. The lower canvas stays transparent (`getImageData(10, 10)` returns `[0,0,0,0]`), so the gray `.paint-surface` background (`#808080`) shows through. The Windows crosshair inverts the pixels under it, and over `#808080` it becomes about `#7F7F7F`, which is invisible. The first click makes Fabric render, the pixel becomes `[255,255,255,255]`, and the crosshair turns black.

An earlier design targeted toolbox-boundary cursor rules. Those changes are already in the code and stay as they are: `cursor: default` on `.paint`, `.paint-tools`, `.paint-size`, `.paint-surface`, `.paint-surface .canvas-container { display: block; cursor: default }`, and `freeDrawingCursor` set equal to `defaultCursor`. They did not fix this bug because the CSS cursor value was never wrong (`.upper-canvas` reports `crosshair` before and after the click). This design adds one synchronous render after construction.

## Glossary

- **Bug_Condition (C)**: A Paint window has just opened and the user has not interacted with the canvas, so the lower canvas is still transparent.
- **Property (P)**: Before any interaction, the lower canvas pixel at (10,10) is `[255,255,255,255]` and the crosshair is visible over the canvas.
- **Preservation**: Drawing tools, undo/redo history (including the initial snapshot), `launchArgs` file loading, the AI wait cursor, tool cursors, and the chrome `cursor: default` rules stay unchanged.
- **Mount effect**: The `useEffect` in `Paint.tsx` that creates the Fabric `Canvas`, the `HistoryStack` and the event handlers.
- **`.paint-surface`**: Scrolling container around the canvas, `background: #808080` in `src/apps/paint/paint.css`.
- **Lower canvas (`.lower-canvas`)**: The Fabric canvas element that holds the rendered pixels. Fabric draws `backgroundColor` into it only when a render runs.
- **`renderAll()` / `requestRenderAll()`**: Fabric render calls. `renderAll()` draws synchronously. `requestRenderAll()` schedules the draw on the next animation frame.

## Bug Details

### Bug Condition

The bug manifests when Paint opens and no render has run. Fabric's constructor sets `backgroundColor` but does not draw it, and the mount effect never calls a render method. Rendering happens only when an interaction (the first click) triggers it.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type PaintWindowState
  OUTPUT: boolean

  RETURN X.justOpened = true
         AND X.userHasInteractedWithCanvas = false
END FUNCTION
```

### Examples

- Open Paint, do not touch the canvas: `lower-canvas.getImageData(10,10,1,1)` is `[0,0,0,0]`, expected `[255,255,255,255]`. The canvas area looks gray.
- Open Paint, hover over the canvas with the pencil tool: the crosshair is invisible against `#808080`. Expected: visible crosshair on white.
- Open Paint, click once: the pixel becomes `[255,255,255,255]` and the cursor is visible (already correct, unchanged).
- Open Paint with a `launchArgs` file: the image loads and renders (already correct, unchanged).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Pencil, brush, eraser, line, rectangle, ellipse and fill drawing as before (3.1).
- Undo and redo use the history including the initial snapshot (3.2).
- Opening Paint with a file via `launchArgs` loads and displays it (3.3).
- The `wait` cursor while AI generation runs (3.4).
- Tool cursors over the canvas: crosshair, or `cell` for fill (3.5).
- Default arrow over Paint chrome from the existing `cursor: default` rules (3.6).
- Reset, load-from-base64 and restore paths keep calling `requestRenderAll` (3.7).

**Scope:**
Everything after the canvas has been rendered once is unaffected. The fix only adds one render at mount.

## Hypothesized Root Cause

Confirmed, not hypothesized:

1. **Missing initial render**: The mount effect creates the Canvas with `backgroundColor: '#ffffff'` and stores the refs without rendering. Fabric draws the background only during a render, so the lower canvas stays `[0,0,0,0]` until the first interaction.
2. **Inverting cursor on gray**: With a transparent canvas, `.paint-surface` (`#808080`) is visible, and the inverting crosshair becomes about `#7F7F7F` on it.

Ruled out: the CSS cursor value (`.upper-canvas` is `crosshair` before and after the click), and the toolbox-boundary cursor rules (already applied, no effect on this symptom).

## Correctness Properties

Property 1: Bug Condition - Canvas is white on open

_For any_ Paint window state where the bug condition holds (isBugCondition returns true), the fixed Paint SHALL have the lower canvas pixel at (10,10) equal to `[255,255,255,255]` without any click or mouse move over the canvas, so the crosshair is visible over it.

**Validates: Requirements 2.1, 2.2**

Property 2: Preservation - Behavior after first render and other paths

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed Paint SHALL behave the same as the original, preserving drawing and fill tools, undo/redo history, `launchArgs` file loading, the AI wait cursor, tool cursors, the chrome default cursor, and the reset/load/restore render paths.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

**File**: `src/apps/paint/Paint.tsx`

**Function**: the canvas lifecycle `useEffect` (~line 382)

**Specific Changes**:
1. **Render synchronously after construction**: call `c.renderAll()` right after `new Canvas(...)`, next to `canvasRef.current = c`. Use `renderAll()` rather than `requestRenderAll()` so the white is painted before the browser's first paint and before any test or user can observe the transparent canvas. A single `renderAll()` of an empty canvas is cheap.
2. **Ordering relative to the snapshot**: put the call either immediately before or immediately after `historyRef.current = new HistoryStack(snapshot())`. The snapshot is `JSON.stringify(c.toJSON())`, which does not depend on rendered pixels, so the order does not change history contents. Place it right after `canvasRef.current = c` and before the snapshot, so the canvas is fully initialized before anything reads it.
3. **No other changes**: the existing cursor CSS and `freeDrawingCursor` changes stay.

**CSS decision (`.paint-surface .canvas-container` white background)**: not added. Reasons: the root cause is the missing render, and the render fixes the observable pixel (the exploration test reads the lower canvas pixel, which CSS cannot change). A CSS background would also hide a missing render in the future and could differ from the canvas background after `backgroundColor` changes (for example when a loaded image resets it). The only benefit is covering the window between mount and the effect running, which is within the same commit and not visible to the user. Keep the change to one line.

## Testing Strategy

### Validation Approach

Surface the bug on unfixed code with an e2e test, then verify the fix and run the preservation suite. Cursor visibility cannot be rendered in headless Playwright, so the white canvas pixel is the observable proxy for the visible crosshair.

### Exploratory Bug Condition Checking

**Goal**: Show the transparent lower canvas on unfixed code and confirm the missing render as the cause.

**Test Plan**: Add `e2e/paint-initial-render.spec.ts`. It uses `freshDesktop` from `e2e/helpers.ts`, double-clicks the Paint desktop icon, waits for `.paint canvas.upper-canvas` to be visible, and without any click or mouse move over the canvas reads `.paint canvas.lower-canvas` `getContext('2d').getImageData(10, 10, 1, 1).data`. Run it on the UNFIXED code.

**Test Cases**:
1. **Initial Pixel Is White**: expects `[255,255,255,255]` at (10,10) (will fail on unfixed code with `[0,0,0,0]`).
2. **Pixel Elsewhere**: expects white at another point, for example (320,240) (will fail on unfixed code).
3. **Pixel After First Click**: after one click, the pixel is white (passes on unfixed code, shows the render trigger).

**Expected Counterexamples**:
- `[0,0,0,0]` at (10,10) before interaction.
- Cause: no render after construction.

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed Paint renders white immediately.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  result := openPaint'(X)
  ASSERT lowerCanvasPixel(result, 10, 10) = [255,255,255,255]
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, behavior is unchanged.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT behavior(X) = behavior'(X)
END FOR
```

**Testing Approach**: Run the existing suites below. They already cover the preserved behavior, so no new preservation test is required.

**Test Cases**:
1. **Cursor Preservation**: `e2e/paint-cursor-preservation.spec.ts` passes.
2. **Toolbox Cursor Rules**: `e2e/paint-cursor-toolbox.spec.ts` passes.
3. **Persistence and launchArgs**: `e2e/paint-persistence.spec.ts` passes, including the `launchArgs` fileId load path.
4. **Pencil Strokes**: `src/apps/paint/pencilStroke*.test.ts` pass.

**Excluded from pass criteria**: `e2e/paint-text-tool.spec.ts` (obsolete, the text tool was removed), `e2e/paint-ai-generation.spec.ts`, and the vitest server and wordpad tests that fail for an unrelated 30s delay.

### Unit Tests

- Not needed beyond the existing `history.test.ts`. The fix is one render call, and jsdom has no real canvas pixels.

### Property-Based Tests

- Existing `pencilStrokePreservation.test.ts` (fast-check) covers canvas and history behavior. No new property tests.

### Integration Tests

- New `e2e/paint-initial-render.spec.ts` (above).
- Existing e2e files listed under Preservation Checking.
