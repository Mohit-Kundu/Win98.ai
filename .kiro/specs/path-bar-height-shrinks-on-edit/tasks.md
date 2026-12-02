# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Path Bar Height Shrinks On Edit
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: The bug is deterministic, so scope the property to the display-to-edit switch (isBugCondition: X.from = "display" AND X.to = "edit"), varying the folder path (depth and name length, including single-segment `C:\`)
  - Add a Playwright test in `e2e/` (for example `e2e/explorer-path-bar-height.spec.ts`, using `e2e/helpers.ts`) that opens File Explorer, measures `getBoundingClientRect()` of the path bar and of its neighboring toolbar items in display mode, clicks the empty area of the bar, and measures again
  - Assert expected behavior from design: input height, top and bottom equal the display-mode values, and the toolbar height and neighbor positions are unchanged
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists)
  - Document counterexamples found (for example, "input is a few pixels shorter than the display bar and the bottom edge is higher") and confirm or refute the hypothesized root cause (display div sets the row height, input has different line height, no shared minimum height)
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 2.1, 2.2_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Path Bar Behavior Outside Display-To-Edit Switch
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: clicking a segment navigates to that folder and does not enter edit mode
  - Observe on UNFIXED code: clicking the empty area enters edit mode with the current path selected
  - Observe on UNFIXED code: Enter navigates to the typed path, Esc cancels without navigating, an invalid path is handled as today, and navigation through the path bar clears the search
  - Observe on UNFIXED code: the display-mode bar's width, height and padding values
  - Write property-based tests (for example with fast-check in Vitest for `AddressBar` plus Playwright for dimensions) capturing these observed behaviors: random folder paths and segment indexes navigate to the expected prefix path, random click/type/Enter/Esc sequences behave as observed, and display-mode dimensions match the recorded values
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 3. Fix for path bar height shrinking on switch to edit mode

  - [x] 3.1 Implement the fix
    - In `src/apps/explorer/explorer.css`, measure the display-mode bar height and the input height, and identify which item sets the toolbar row height
    - Add a shared `min-height` on `.explorer-path` equal to the current display-mode height so requirement 3.7 holds
    - In `.explorer-path-input`, set `line-height` to the display-mode value, `margin: 0`, `outline: none` (or an outline that does not change layout), and `align-self: stretch`
    - Keep `AddressBar.tsx` unchanged; fallback only if CSS cannot match heights: render the input inside the same `div.explorer-path` wrapper and check no test depends on the `input.explorer-path` selector
    - _Bug_Condition: isBugCondition(X) where X.from = "display" AND X.to = "edit" AND renderedHeight(input) < renderedHeight(displayBar)_
    - _Expected_Behavior: result.inputHeight = result.displayHeight AND result.inputTop = result.displayTop AND result.inputBottom = result.displayBottom AND toolbarLayoutUnchanged(result)_
    - _Preservation: segment navigation, click-to-edit with selected path, Enter/Esc handling, invalid path handling, search clearing, and display-mode dimensions and styling are unchanged_
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Path Bar Keeps Its Height When Entering Edit Mode
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from task 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - _Requirements: 2.1, 2.2_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Path Bar Behavior Outside Display-To-Edit Switch
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from task 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after fix (no regressions)

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
