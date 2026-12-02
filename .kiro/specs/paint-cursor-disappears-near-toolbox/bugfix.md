# Bugfix Requirements Document

## Introduction

In the Paint app, the mouse cursor is invisible over the drawing canvas on a freshly opened Paint window, until the user clicks the canvas for the first time. After the first click the white canvas appears and the cursor is visible.

An earlier fix (`cursor: default` on Paint chrome and `freeDrawingCursor = defaultCursor`) did not resolve this. Playwright diagnosis shows the actual cause: the Fabric canvas is constructed with `backgroundColor: '#ffffff'` in the mount effect of `src/apps/paint/Paint.tsx`, but no render is requested afterwards. The lower-canvas pixels stay transparent (`getImageData` at (10,10) returns `[0,0,0,0]`), so the gray `.paint-surface` background (`#808080`) shows through. The Windows crosshair cursor is an inverting cursor, and over `#808080` it inverts to about `#7F7F7F`, which makes it invisible. After the first click, Fabric renders and the pixel becomes `[255,255,255,255]`, so the crosshair turns black and is visible. The hover cursor on `.upper-canvas` is `crosshair` both before and after the click, so the CSS cursor value is not at fault. The reset, load-from-base64 and restore paths already call `requestRenderAll`.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a Paint window has just opened and the user has not yet clicked the canvas THEN the system leaves the Fabric lower-canvas pixels transparent, so the gray `.paint-surface` background (`#808080`) shows instead of white.

1.2 WHEN the pointer is over the canvas of a freshly opened Paint window before the first click THEN the system shows an effectively invisible crosshair cursor, because the inverting cursor blends with the gray background.

### Expected Behavior (Correct)

2.1 WHEN a Paint window has just opened, before any user interaction, THEN the system SHALL render the canvas background white (`[255,255,255,255]` at (10,10)).

2.2 WHEN the pointer is over the canvas of a freshly opened Paint window before the first click THEN the system SHALL show a visible crosshair cursor.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the user draws with the pencil, brush, eraser, line, rectangle or ellipse tool, or uses the fill tool THEN the system SHALL CONTINUE TO draw and fill as before.

3.2 WHEN the user performs undo or redo THEN the system SHALL CONTINUE TO use the history, including the initial snapshot, as before.

3.3 WHEN Paint opens with a file supplied through `launchArgs` THEN the system SHALL CONTINUE TO load and display that file as before.

3.4 WHEN Paint is generating an AI image THEN the system SHALL CONTINUE TO show the wait cursor.

3.5 WHEN a tool is active over the canvas THEN the system SHALL CONTINUE TO show that tool's cursor (crosshair, or cell for fill).

3.6 WHEN the pointer is over Paint chrome (toolbox, buttons, palette) THEN the system SHALL CONTINUE TO show the default arrow cursor from the earlier `cursor: default` rules, which stay in place.

3.7 WHEN the canvas is reset, loaded from base64 or restored THEN the system SHALL CONTINUE TO render as before.

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type PaintWindowState
  OUTPUT: boolean

  RETURN X.justOpened = true
         AND X.userHasInteractedWithCanvas = false
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  result ← openPaint'(X)
  ASSERT lowerCanvasPixel(result, 10, 10) = [255,255,255,255]
         AND crosshairVisibleOverCanvas(result)
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT behavior(X) = behavior'(X)
END FOR
```
