# input-control-protocol

A small, language-agnostic request/response protocol for driving a single
host's mouse and keyboard from a browser extension (or any other client).
It describes **what** an input command looks like on the wire, not **how**
a backend executes it — so a Python host using OS-level input, a JavaScript
bridge using Chrome DevTools Protocol, and a hypothetical Rust/Go host using
anything else can all be drop-in replacements for each other as long as they
honour the same envelope shape.

## Canonical implementations

| Implementation | Language | Transport | Backend class | Repo / path |
|---|---|---|---|---|
| [`python-input-control`](../python-input-control) | Python | Native messaging (stdio, 4-byte LE length + UTF-8 JSON) | OS-input (pyautogui + pynput) | sibling submodule in `browser-agent-ext/lib` |
| [`browser-agent-input-control`](../browser-agent-input-control) | JavaScript (MV3 service worker) | In-process direct async call | CDP (`chrome.debugger` + `Input.dispatch*Event`) | sibling lib |

### Compliance tiers

This package distinguishes two compliance levels; see
[`TRANSPORTS.md`](./TRANSPORTS.md) for the normative definitions.

- **Protocol-compatible.** Accepts the request envelope defined in
  [`PROTOCOL.md`](./PROTOCOL.md) and emits the response envelope with the
  same field semantics and error strings. No specific transport set is
  required — a protocol-compatible implementation MAY ship only one
  transport (for example: CDP-only in-process, or native-messaging-only).
- **v1 reference-profile compliant.** Protocol-compatible **and** supports
  both normative v1 transports — native messaging (stdio, 4-byte LE length
  + UTF-8 JSON) and in-process direct async call — with the framing and
  cancellation semantics documented in [`TRANSPORTS.md`](./TRANSPORTS.md).

A third-party backend that implements only one transport is
protocol-compatible but not v1 reference-profile compliant. Both are
valid targets; pick the one that matches your deployment.

## Versioning

This protocol follows [semantic versioning](https://semver.org/) applied to the
**message shape**, not to any particular implementation:

- **Major** bumps indicate a breaking change to the request or response
  envelope, to the set of supported commands, to a required field on an
  existing command, or to a standard error string that clients parse.
- **Minor** bumps add a new command, a new optional field, or a new
  informative transport, in a way that existing clients keep working.
- **Patch** bumps are editorial-only (docs clarifications, typo fixes).

The current version is **v1.0.0**, frozen on 2026-04-18. See
[`CHANGELOG.md`](./CHANGELOG.md).

## Contents

- [`PROTOCOL.md`](./PROTOCOL.md) — canonical request / response envelope,
  JSON Schema, field rules.
- [`COMMANDS.md`](./COMMANDS.md) — one section per command with params
  schema, behavioural contract, error cases, and three worked examples.
- [`CONTEXT.md`](./CONTEXT.md) — `BrowserContext` fields and which
  backend classes use them.
- [`ERRORS.md`](./ERRORS.md) — error envelope, standard error messages,
  and guidance on surfacing vs retrying.
- [`TRANSPORTS.md`](./TRANSPORTS.md) — normative native-messaging and
  in-process transports, plus an informative WebSocket/TCP section (no
  v1 reference code).
- [`BACKENDS.md`](./BACKENDS.md) — implementer guidance for OS-input,
  CDP/viewport, and headless/test backends, including rate-limit and
  human-like-jitter expectations.
- [`CHANGELOG.md`](./CHANGELOG.md) — version history.
- [`examples/`](./examples) — ≥ 12 request/response JSON pairs covering
  happy paths and error paths.
- [`tests/`](./tests) — minimal Node-based compliance harness (see
  [Running the compliance harness](#running-the-compliance-harness) below).
- [`LICENSE`](./LICENSE) — MIT.

## Running the compliance harness

The package ships a tiny Node-based harness that validates the example
JSON pairs against the documented rules. It uses **only built-in Node
modules** — no `npm install` step is required. Any Node ≥ 18 works.

Two equivalent entry points:

```bash
# Option 1: node's built-in test runner (recommended)
node --test ./tests/*.test.js

# Option 2: run the plain validator script
node ./scripts/validate-examples.mjs
```

The harness checks, at minimum:

1. Every JSON file under [`examples/`](./examples) parses.
2. Every request example's `command` is one of the canonical command
   names listed in [`PROTOCOL.md`](./PROTOCOL.md) (action commands plus
   `cancel`).
3. Every error response's `error` string appears verbatim (after
   substituting the documented `<name>` / `<x>` / `<y>` / `<N>` / `<M>`
   placeholders) somewhere in [`ERRORS.md`](./ERRORS.md).

If any example drifts from the docs, the harness fails with a line
identifying the offending file.

## Quick shape

Request:

```json
{
  "id": "b3e2a7f4-8ce2-4c6a-94ab-1f7e55cafed0",
  "command": "mouse_click",
  "params": { "x": 320, "y": 240 },
  "context": {
    "screenX": 0, "screenY": 0,
    "outerHeight": 900, "innerHeight": 820,
    "outerWidth": 1440, "innerWidth": 1440,
    "devicePixelRatio": 1,
    "scrollX": 0, "scrollY": 0
  }
}
```

Response:

```json
{ "id": "b3e2a7f4-8ce2-4c6a-94ab-1f7e55cafed0", "status": "ok", "error": null }
```

See [`PROTOCOL.md`](./PROTOCOL.md) for the full schema.
