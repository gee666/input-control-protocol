# Changelog

All notable changes to the `input-control-protocol` are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/) on
the message shape — see [`README.md`](./README.md#versioning).

## v1.1.0 — Unreleased

*Minor.* Existing clients and hosts keep working.

### Added

- Optional `context.viewportScreenX` / `context.viewportScreenY`: the
  measured viewport origin (screen DIPs divided by page zoom). When present,
  OS backends use it instead of the window-geometry heuristic, which makes
  the translation exact for asymmetric browser chrome and any page zoom.
  See [`CONTEXT.md`](./CONTEXT.md) "Coordinate Translation".

### Changed

- `context` is optional. Without it, OS-input backends treat pointer
  `x` / `y` as absolute physical screen pixels. `"context": null` is still
  rejected.

## v1.0.1 — 2026-04-21

*Editorial patch.* No wire-shape or semantic change to the v1.0.0 contract
for action commands; clarifies several previously-contradictory rules.

### Clarified

- **`cancel` response ordering.** `cancel` is a control-plane command and
  responds **before** the cancelled action command; request-order response
  delivery applies only to action commands. See
  [`PROTOCOL.md`](./PROTOCOL.md) "Ordering and Concurrency",
  [`COMMANDS.md`](./COMMANDS.md) `cancel`, and
  [`TRANSPORTS.md`](./TRANSPORTS.md) "Ordering".
- **Request envelope schema.** The envelope schema validates shape, not
  the command name; unknown commands are a **dispatcher** error
  (`Unknown command: <name>`), not a schema error. This keeps `cancel`
  and the unknown-command example representable.
- **`params` extensibility.** Per-command `params` schemas are **strict**
  (`additionalProperties: false`); unknown keys are rejected. Adding a
  new optional `params` key is a **minor** version bump.
- **Transport compliance tiers.** Split "protocol-compatible" (same
  envelope) from "v1 reference-profile compliant" (both normative
  transports). See [`README.md`](./README.md) and
  [`TRANSPORTS.md`](./TRANSPORTS.md).
- **`scrollX` / `scrollY` (context).** Informational only in v1; NOT used
  for viewport→screen coordinate translation. Aligns prose with the
  reference implementation
  (`python-input-control/src/python_input_control/platform.py`). See
  [`CONTEXT.md`](./CONTEXT.md) and [`BACKENDS.md`](./BACKENDS.md).
- **Cancellation cleanup.** On cancel or exception, any currently-held
  mouse buttons or keyboard modifiers MUST be released before the
  response is emitted. See [`COMMANDS.md`](./COMMANDS.md) and
  [`BACKENDS.md`](./BACKENDS.md).
- **Width validation errors.** Added `Browser widths must be greater
  than or equal to zero` and
  `Field 'context.outerWidth' must be greater than or equal to 'context.innerWidth'`
  to the [`ERRORS.md`](./ERRORS.md) catalogue.
- **Single source of truth.** Added a short section to
  [`PROTOCOL.md`](./PROTOCOL.md) listing which document is authoritative
  for the command set, field rules, error strings, context shape, and
  transport compliance tiers.

### Added

- Node-based compliance harness under [`tests/`](./tests) and a
  [`scripts/validate-examples.mjs`](./scripts/validate-examples.mjs)
  runnable script. Both use Node built-ins only (no `npm install`) and
  check that every example in [`examples/`](./examples) parses, uses a
  canonical command name, and — for error responses — matches an error
  template documented in [`ERRORS.md`](./ERRORS.md).

## v1.0.0 — 2026-04-18

*Initial frozen shape.* Distills the behaviour of the
`python-input-control` reference host and freezes it as the canonical
protocol, adjusted so that pure-viewport backends (CDP, headless) MAY
ignore geometry fields in `context` without losing compliance.

### Added

- Request envelope `{id, command, params, context}` with field rules
  (see [`PROTOCOL.md`](./PROTOCOL.md)).
- Response envelope `{id, status, error?}` with `status ∈ {"ok", "error"}`.
- Command set (see [`COMMANDS.md`](./COMMANDS.md)):
  `mouse_move`, `mouse_click`, `scroll`, `type`, `press_key`,
  `press_shortcut`, `pause`, `sequence`. Plus the connection-level
  control command `cancel`.
- `BrowserContext` field definitions and backend-class applicability
  table (see [`CONTEXT.md`](./CONTEXT.md)).
- Standard error-message catalogue (see [`ERRORS.md`](./ERRORS.md)).
- Normative transports: Chrome **native messaging** (4-byte LE length +
  UTF-8 JSON, 4 MiB cap) and **in-process** direct async call
  (see [`TRANSPORTS.md`](./TRANSPORTS.md)).
- Informative (non-normative for v1) WebSocket / TCP transport sketch.
- Backend-implementer guide covering OS-input, CDP/viewport, and
  headless/test classes plus rate-limit and human-like-jitter
  expectations (see [`BACKENDS.md`](./BACKENDS.md)).
- 14 worked JSON example pairs under [`examples/`](./examples) covering
  every command's happy path plus validation, unknown-command,
  out-of-bounds, and cancelled error paths.

### Clarified (relative to the Python reference host)

- `context` fields are **required** on the wire but are **advisory** for
  pure-viewport backends (CDP, headless), which MAY ignore every
  geometry field. OS-input backends MUST continue to use them for
  viewport→screen translation and bounds checking.
