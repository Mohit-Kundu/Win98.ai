# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Canvas Is White On Open
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the missing initial render
  - **Scoped PBT Approach**: The bug is deterministic, so scope the property to the concrete case: Paint just opened and no canvas interaction (isBugCondition: `X.justOpened = true AND X.userHasInteractedWithCanvas = false`)
  - Add Playwright spec `e2e/paint-initial-render.spec.ts` using `freshDesktop` from `e2e/helpers.ts`
  - Double-click the Paint desktop icon and wait for `.paint canvas.upper-canvas` to be visible
  - Without any click or mouse move over the canvas, read `.paint canvas.lower-canvas` `getContext('2d').getImageData(x, y, 1, 1).data`
  - Test case 1: pixel at (10,10) equals `[255,255,255,255]`
  - Test case 2: pixel at another point, for example (320,240), equals `[255,255,255,255]`
  - Test case 3: after one click on the canvas, the pixel is white (passes on unfixed code, shows the render trigger)
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test cases 1 and 2 FAIL (this is correct - it proves the bug exists)
  - Document counterexamples found (for example, "getImageData(10,10) returns [0,0,0,0] before interaction")
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 2.1, 2.2_

- [x] 2. Write preservation checks (BEFORE implementing fix)
  - **Property 2: Preservation** - Behavior After First Render And Other Paths
  - **IMPORTANT**: Follow observation-first methodology
  - The existing suites already cover the preserved behavior, so no new preservation test is written
  - Observe on UNFIXED code: run `e2e/paint-cursor-preservation.spec.ts` (tool cursors, wait cursor)
  - Observe on UNFIXED code: run `e2e/paint-cursor-toolbox.spec.ts` (chrome `cursor: default` rules)
  - Observe on UNFIXED code: run `e2e/paint-persistence.spec.ts`, including the `launchArgs` fileId load path
  - Observe on UNFIXED code: run `src/apps/paint/pencilStroke*.test.ts` (fast-check canvas and history behavior)
  - Exclude from pass criteria: `e2e/paint-text-tool.spec.ts` (obsolete, text tool removed), `e2e/paint-ai-generation.spec.ts`, and the vitest server and wordpad tests that fail for an unrelated 30s delay
  - Record any failures in the remaining suites as the baseline
  - **EXPECTED OUTCOME**: Suites PASS (this confirms baseline behavior to preserve)
  - Mark task complete when the suites have been run and the baseline is recorded
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 3. Fix for missing initial canvas render in Paint

  - [x] 3.1 Implement the fix
    - In `src/apps/paint/Paint.tsx`, in the canvas mount `useEffect` (~line 382), add `c.renderAll()` right after `canvasRef.current = c` and before `historyRef.current = new HistoryStack(snapshot())`
    - Use `renderAll()` (synchronous), not `requestRenderAll()`, so the white is painted before the first browser paint
    - Do not add a CSS background to `.paint-surface .canvas-container`
    - Keep the existing cursor CSS and `freeDrawingCursor` changes unchanged
    - _Bug_Condition: isBugCondition(X) where X.justOpened = true AND X.userHasInteractedWithCanvas = false_
    - _Expected_Behavior: lowerCanvasPixel(openPaint'(X), 10, 10) = [255,255,255,255] and crosshair visible over canvas_
    - _Preservation: drawing tools, undo/redo history, launchArgs loading, wait cursor, tool cursors, chrome default cursor, reset/load/restore render paths_
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Canvas Is White On Open
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - Run `e2e/paint-initial-render.spec.ts`
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - _Requirements: 2.1, 2.2_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Behavior After First Render And Other Paths
    - **IMPORTANT**: Re-run the SAME suites from task 2 - do NOT write new tests
    - Run `e2e/paint-cursor-preservation.spec.ts`, `e2e/paint-cursor-toolbox.spec.ts`, `e2e/paint-persistence.spec.ts` and `src/apps/paint/pencilStroke*.test.ts`
    - Keep the same exclusions as task 2
    - **EXPECTED OUTCOME**: Suites PASS (confirms no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, excluding the obsolete and unrelated suites listed in task 2, and ask the user if questions arise.
