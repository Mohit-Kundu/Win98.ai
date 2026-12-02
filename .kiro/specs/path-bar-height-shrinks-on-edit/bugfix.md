# Bugfix Requirements Document

## Introduction

The File Explorer path bar (`src/apps/explorer/AddressBar.tsx`, styled in `src/apps/explorer/explorer.css`) shows clickable path segments. Clicking its empty area switches it to a text input (`explorer-path explorer-path-input`) with the path selected. On that switch the bar gets shorter, because its bottom edge moves up, which shifts the toolbar layout. The input appears to take its intrinsic height instead of stretching like the display-mode div, which sits in a toolbar using `align-items: stretch`. The bar must keep the same height in both modes. All other path bar behavior is correct and must not change.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the path bar switches from display mode to edit mode THEN the system renders the input with a smaller height than the display-mode bar, moving the bottom edge up

1.2 WHEN the path bar switches from display mode to edit mode THEN the system shifts the toolbar layout because the bar height changes

### Expected Behavior (Correct)

2.1 WHEN the path bar switches from display mode to edit mode THEN the system SHALL render the input with exactly the same height as the display-mode bar, with the same top and bottom edges

2.2 WHEN the path bar switches between display mode and edit mode, in either direction, THEN the system SHALL keep the toolbar layout unchanged, with no height or position shift of the bar or neighboring toolbar items

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a path segment is clicked in display mode THEN the system SHALL CONTINUE TO navigate to that folder

3.2 WHEN the empty area of the path bar is clicked THEN the system SHALL CONTINUE TO switch to edit mode with the current path selected

3.3 WHEN a path is typed in edit mode and Enter is pressed THEN the system SHALL CONTINUE TO navigate to that path

3.4 WHEN Esc is pressed in edit mode THEN the system SHALL CONTINUE TO cancel editing and return to display mode without navigating

3.5 WHEN an invalid path is submitted THEN the system SHALL CONTINUE TO handle the error as it does today

3.6 WHEN navigation through the path bar occurs THEN the system SHALL CONTINUE TO clear the search as it does today

3.7 WHEN the path bar is in display mode THEN the system SHALL CONTINUE TO render at its current height, width, padding, and styling

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type PathBarStateChange
  OUTPUT: boolean

  RETURN X.from = "display" AND X.to = "edit"
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← pathBar'(X)
  ASSERT result.inputHeight = result.displayHeight
     AND result.inputTop = result.displayTop
     AND result.inputBottom = result.displayBottom
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT pathBar(X) = pathBar'(X)
END FOR
```
