# Path Bar Height Shrinks On Edit Bugfix Design

## Overview

In the File Explorer toolbar, the path bar is a `div.explorer-path` in display mode and an `input.explorer-path.explorer-path-input` in edit mode. When the user clicks the empty area of the bar, the input replaces the div and the bar becomes shorter, with its bottom edge moving up. The toolbar then shifts.

The fix is CSS-only, in `src/apps/explorer/explorer.css`. The input gets the same box metrics as the display-mode div (box sizing, padding, line height, minimum height), so both modes produce the same toolbar height and the same bar height. `AddressBar.tsx` keeps its behavior. The root cause is a hypothesis and the first test step confirms it by measuring the real boxes.

## Glossary

- **Bug_Condition (C)**: A path bar state change from display mode to edit mode.
- **Property (P)**: After the change, the input has the same height, top edge and bottom edge as the display-mode bar, and the toolbar does not move.
- **Preservation**: All other path bar behavior (segment navigation, click-to-edit, Enter, Esc, invalid path handling, search clearing, display-mode styling) stays unchanged.
- **AddressBar**: The component in `src/apps/explorer/AddressBar.tsx` that renders the path bar in display or edit mode.
- **explorer-path**: The class in `src/apps/explorer/explorer.css` shared by both modes. It sets `display: flex`, `align-items: center`, `padding: 2px 4px` and `box-sizing: border-box`.
- **explorer-path-input**: The edit-mode modifier class. It sets only `font: inherit` and `border: 0`.
- **explorer-toolbar**: The flex row (`align-items: stretch`, `flex-wrap: nowrap`, `padding: 8px 2px`) that contains the path bar and the other toolbar items.

## Bug Details

### Bug Condition

The bug manifests when the path bar switches from display mode to edit mode. The display div is likely the tallest item in the toolbar row, because its segment buttons add line height and padding. When the input replaces it, the input's own height rules (a replaced form control with different line height and no explicit height) make the row shorter. The input then stretches only to the shorter row, so the bottom edge moves up and neighboring items shift.

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type PathBarStateChange
  OUTPUT: boolean

  RETURN X.from = "display" AND X.to = "edit"
         AND renderedHeight(input) < renderedHeight(displayBar)
END FUNCTION
```

### Examples

- Click the empty area of the path bar showing `C:\Windows`. Expected: the input has the same height and bottom edge as the bar. Actual: the input is shorter and the bottom edge moves up.
- Click the empty area, then press Esc. Expected: the bar returns to display mode with no shift. Actual: the toolbar shifts back to the original height.
- Click the empty area, type a path and press Enter. Expected: navigation works and the bar is the same height throughout. Actual: navigation works, but the bar height changes during editing.
- Edge case: click a path segment. Expected: navigates to that folder and does not enter edit mode. This is not the bug condition and does not change.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Clicking a path segment navigates to that folder.
- Clicking the empty area enters edit mode with the current path selected.
- Enter in edit mode navigates to the typed path. Esc cancels without navigating.
- An invalid path is handled as it is today, and navigation through the path bar clears the search as it does today.
- The display-mode bar keeps its current height, width, padding and styling.

**Scope:**
All inputs that are not a display-to-edit switch are unaffected by this fix. This includes:
- Mouse clicks on path segments and on other toolbar items.
- Keyboard input inside the input (typing, Enter, Esc, blur).
- Rendering of the bar in display mode.

## Hypothesized Root Cause

Based on the bug description, the most likely issues are:

1. **Different intrinsic height**: The input has its own line height and internal padding from the browser default stylesheet, which differ from the div's content (segment buttons with `all: unset` and `padding: 0 1px`). With `height: auto`, the input's content height is smaller.
   - The toolbar row height is set by the tallest item. If the div was the tallest, the row shrinks when it is replaced.

2. **No shared minimum height**: Neither mode declares a height or `min-height`, so each mode's height depends on its content.

3. **Mismatched box model details**: `explorer-path-input` sets `border: 0` and `font: inherit` but does not set `line-height`, `margin` or `outline` to match the div. The browser default input padding and margin may also differ, though `padding: 2px 4px` from `.explorer-path` should apply.

4. **Focus outline or `display: flex` ignored on input**: `display: flex` and `align-items: center` have no effect on an input's inner text box, so vertical centering differs between modes.

## Correctness Properties

Property 1: Bug Condition - Path bar keeps its height when entering edit mode

_For any_ path bar state change where the bug condition holds (isBugCondition returns true), the fixed component SHALL render the input with the same height, top edge and bottom edge as the display-mode bar, and SHALL leave the toolbar layout and the position of neighboring toolbar items unchanged.

**Validates: Requirements 2.1, 2.2**

Property 2: Preservation - Path bar behavior outside the display-to-edit switch

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed component SHALL produce the same result as the original component, preserving segment navigation, click-to-edit with the path selected, Enter and Esc handling, invalid path handling, search clearing, and display-mode dimensions and styling.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct:

**File**: `src/apps/explorer/explorer.css`

**Selectors**: `.explorer-path`, `.explorer-path-input`

**Specific Changes**:
1. **Measure first**: In a browser, record the display-mode bar height and the input height. Identify which item sets the row height.
2. **Shared height**: Give both modes the same height from one rule on `.explorer-path`, for example a `min-height` equal to the measured display-mode height. Keep the value equal to today's display-mode height so requirement 3.7 holds.
3. **Match input metrics**: In `.explorer-path-input`, set `line-height` to the display-mode value, `margin: 0`, `outline: none` (or an outline that does not change layout), and `align-self: stretch` so the input fills the row.
4. **No change to the component**: Keep `AddressBar.tsx` as is. If CSS alone cannot match the heights, the fallback is to render the input inside the same `div.explorer-path` wrapper, which keeps the box identical in both modes. That fallback changes the DOM and needs a check that no test depends on the `input.explorer-path` selector.

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code, then verify the fix works correctly and preserves existing behavior.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm or refute the root cause analysis. If we refute, we will need to re-hypothesize.

**Test Plan**: Write a Playwright test in `e2e/` that opens File Explorer, measures `getBoundingClientRect()` of the path bar and of the toolbar's neighboring items in display mode, clicks the empty area of the bar, and measures again. Run it on the UNFIXED code to observe failures and understand the root cause.

**Test Cases**:
1. **Bar Height Test**: Compare the bar height before and after entering edit mode (will fail on unfixed code).
2. **Bottom Edge Test**: Compare the bar's top and bottom coordinates in both modes (will fail on unfixed code).
3. **Toolbar Shift Test**: Compare the toolbar height and the positions of neighboring items in both modes (will fail on unfixed code).
4. **Short Path Test**: Repeat with a single-segment path such as `C:\` (may fail on unfixed code).

**Expected Counterexamples**:
- The input height is smaller than the display bar height by a few pixels, and the bottom edge is higher.
- Possible causes: the display div sets the row height, the input has a different line height, no shared minimum height.

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed component produces the expected behavior.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := pathBar_fixed(input)
  ASSERT result.inputHeight = result.displayHeight
     AND result.inputTop = result.displayTop
     AND result.inputBottom = result.displayBottom
     AND toolbarLayoutUnchanged(result)
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed component produces the same result as the original component.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT pathBar_original(input) = pathBar_fixed(input)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:
- It generates many test cases automatically across the input domain
- It catches edge cases that manual unit tests might miss
- It provides strong guarantees that behavior is unchanged for all non-buggy inputs

**Test Plan**: Observe behavior on UNFIXED code first for segment clicks, typed paths, Esc and display-mode dimensions, then write tests capturing that behavior.

**Test Cases**:
1. **Segment Navigation Preservation**: Clicking any segment navigates to that folder, as on unfixed code.
2. **Edit Commit and Cancel Preservation**: Enter navigates, Esc cancels, and an invalid path is handled as before.
3. **Display Dimensions Preservation**: The display-mode bar's width, height and padding match the values recorded on unfixed code.

### Unit Tests

- Render `AddressBar` and check that clicking the empty area shows the input with the path selected.
- Check that Enter calls `onNavigate` with the trimmed path, and that Enter with an unchanged path does not.
- Check that Esc and blur return to display mode without calling `onNavigate`.

### Property-Based Tests

- Generate random folder paths (varying depth and name length) and check that the input height equals the display bar height after entering edit mode.
- Generate random path segment indexes and check that clicking a segment navigates to the expected prefix path.
- Generate random sequences of click, type, Enter and Esc actions and check that the bar height is the same at every step.

### Integration Tests

- Open File Explorer, enter and leave edit mode several times, and check that the toolbar and neighboring items stay in place.
- Navigate through the path bar and check that the search is cleared and the folder content updates.
- Resize the Explorer window and check that the heights stay equal in both modes.
