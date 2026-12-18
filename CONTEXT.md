# Browser Context

The optional `context` field on a request (see [PROTOCOL.md](./PROTOCOL.md))
carries the browser's **viewport and window geometry** at the moment the
command was issued. OS-input backends use it to translate viewport-relative
coordinates into physical screen pixels, and to bounds-check the result
against the virtual desktop before actuating any input.

`context` is **optional** (since v1.1.0):

- **Present** — pointer `x` / `y` are viewport-relative CSS pixels and are
  translated as described below. Browser clients SHOULD always send it.
- **Absent** — pointer `x` / `y` are **absolute physical screen pixels**
  (for driving non-browser targets). OS-input backends use them as-is and
  still bounds-check them. Pure-viewport backends treat them as viewport
  coordinates as always.

An explicit `"context": null` is still a validation error.

## Fields

All fields in the first table are **required numbers** whenever `context` is
present (JSON numbers; no strings, no `null`). They map 1-to-1 to
`BrowserContext` in the reference Python implementation.

| Field              | Meaning                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `screenX`          | Browser window top-left **X** in virtual-desktop coordinates.              |
| `screenY`          | Browser window top-left **Y** in virtual-desktop coordinates.              |
| `outerWidth`       | Full browser window **width**, including chrome (toolbar, borders).        |
| `outerHeight`      | Full browser window **height**, including chrome.                          |
| `innerWidth`       | Viewport (content area) **width** in CSS pixels.                           |
| `innerHeight`      | Viewport (content area) **height** in CSS pixels.                          |
| `devicePixelRatio` | CSS-px to device-px ratio of the window. Must be **greater than zero**.   |
| `scrollX`          | Current horizontal scroll offset of the document, in CSS pixels. **Informational only in v1** — not used for coordinate translation. |
| `scrollY`          | Current vertical scroll offset of the document, in CSS pixels. **Informational only in v1** — not used for coordinate translation.   |

### Optional fields

| Field              | Meaning                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `viewportScreenX`  | Measured viewport top-left **X**: screen DIPs (the units of `window.screenX`) divided by the page zoom, i.e. CSS px of the page. |
| `viewportScreenY`  | Measured viewport top-left **Y**, same units.                              |

Both or neither MUST be present, and both MUST be finite numbers. Send them
only while a fresh measurement exists; drop them as soon as the window
geometry (`screenX`, `screenY`, `outer*`, `inner*`, `devicePixelRatio`)
differs from the geometry at measurement time.

> **Note on `scrollX` / `scrollY` (v1).** These fields are carried on the
> wire for forward compatibility and diagnostics, but the v1 reference host
> (`python-input-control/src/python_input_control/platform.py::translate_viewport_to_physical_screen`)
> **does not** add `scrollX` / `scrollY` to the viewport→screen translation.
> Incoming `x` / `y` are already viewport-relative CSS pixels. Third-party
> OS backends **MUST NOT** apply `scrollX` / `scrollY` as an additional
> translation term in v1; doing so would systematically mis-target clicks
> on scrolled pages.

### Example

```json
{
  "screenX": 100,
  "screenY": 80,
  "outerWidth": 1280,
  "outerHeight": 900,
  "innerWidth": 1280,
  "innerHeight": 820,
  "devicePixelRatio": 1.25,
  "scrollX": 0,
  "scrollY": 420
}
```

## Validation Rules

The server rejects a request whose `context` violates any of these rules.
These rules mirror `_parse_browser_context` in the Python host; the exact
error strings are listed in [ERRORS.md](./ERRORS.md).

- If present, `context` MUST be an object (not array, not `null`).
- Every required field listed above MUST be present and MUST be a finite JSON number.
- `viewportScreenX` / `viewportScreenY` MUST be provided together and MUST
  be finite JSON numbers.
- `devicePixelRatio` MUST be **greater than zero**.
- `outerHeight`, `innerHeight`, `outerWidth`, `innerWidth` MUST be
  **greater than or equal to zero**.
- `outerHeight` MUST be `>= innerHeight`.
- `outerWidth` MUST be `>= innerWidth`.

Note that `screenX`, `screenY`, `scrollX`, and `scrollY` are allowed to be
negative (e.g. a window positioned on a monitor to the left of the primary
display, or a scroll offset of `-0`).

## Coordinate Translation

OS backends translate a viewport point `(x, y)` into physical screen pixels as

```text
physicalX = (originX + x) * devicePixelRatio
physicalY = (originY + y) * devicePixelRatio
```

When `viewportScreenX` / `viewportScreenY` are present they are the origin.
Otherwise the origin is a heuristic derived from the window geometry
(side chrome split evenly, the rest of the height on top):

```text
originX = screenX + (outerWidth  - innerWidth)  / 2
originY = screenY + (outerHeight - innerHeight)
```

The heuristic is only exact at 100% page zoom with symmetric side chrome
(a side panel on one side breaks it).

Why the measured origin is in zoomed CSS px: in Chrome, `window.screenX`,
`outerWidth` and `MouseEvent.screenX` are in screen DIPs and unaffected by
page zoom, while `clientX` and `innerWidth` are CSS px of the zoomed page,
and `devicePixelRatio = deviceScaleFactor * zoom`. The exact physical point
is `deviceScaleFactor * (originDip + x * zoom)`, which equals
`(originDip / zoom + x) * devicePixelRatio`. Hence
`viewportScreenX = originDip / zoom`.

`scrollX` / `scrollY` do **not** appear in this formula in v1 — see the
note in the Fields table above. Exact translation is the backend's
responsibility and MUST follow
`python-input-control/src/python_input_control/platform.py::translate_viewport_to_physical_screen`;
the formula above is a sketch.

## Backend-Class Applicability

Different backends consume different subsets of `context`. Browser clients
SHOULD always send it with every required field; it is the backend that
chooses what to use.

| Backend class                                                          | Uses geometry                            | Notes                                                                                                  |
| ---------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **OS-mapping** (pyautogui, pynput, enigo, robotjs, …)                  | **MUST** use the geometry fields         | Translates viewport → physical screen pixels, then bounds-checks against the virtual desktop.          |
| **Pure-viewport** (CDP `Input.dispatch*Event`, headless Chromium)      | MAY ignore all geometry fields           | Uses viewport-relative coordinates directly; no OS translation needed.                                 |
| **Headless / test** (fakes, in-memory stubs)                           | MAY ignore all fields                    | Typically records commands as-is for assertions.                                                       |

An OS-mapping backend that receives translated coordinates falling outside
the virtual desktop bounds MUST refuse to actuate input; see the
`"Coordinates (...) fall outside the virtual desktop bounds"` and
`"Virtual desktop bounds are unavailable; ..."` errors in
[ERRORS.md](./ERRORS.md).

## Computing `context` in the Page

A content script or injected helper can build a `context` object straight
from `window`:

```js
function buildBrowserContext() {
  return {
    screenX:          window.screenX,
    screenY:          window.screenY,
    outerWidth:       window.outerWidth,
    outerHeight:      window.outerHeight,
    innerWidth:       window.innerWidth,
    innerHeight:      window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    scrollX:          window.scrollX,
    scrollY:          window.scrollY,
  };
}
```

To measure the origin, listen for trusted pointer events (`pointermove`,
`pointerdown`, `pointerup`; their `clientX` / `clientY` are fractional).
Page zoom is not exposed to pages, so measure it from two events under
unchanged geometry and derive the origin from the latest event:

```js
zoom            = (e2.screenX - e1.screenX) / (e2.clientX - e1.clientX); // use the axis with more travel
viewportScreenX = e2.screenX / zoom - e2.clientX;
viewportScreenY = e2.screenY / zoom - e2.clientY;
```

At 100% zoom this is simply `screenX - clientX`. The reference client is
`browser-agent-core/content/extractor.js` (`createViewportOriginTracker`).

Capture `context` as close to the moment of the command as practical: a
resize or window move between capture and dispatch will skew the coordinate
translation. (Because v1 does **not** use `scrollX`/`scrollY` for
translation, a scroll between capture and dispatch does not by itself skew
translation, but it does change which page element sits under the
viewport-relative coordinates the caller computed.)
