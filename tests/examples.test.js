// Compliance tests for the input-control-protocol example pairs.
// Run with: node --test ./tests/*.test.js
//
// Uses only Node built-ins.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  loadCanonicalCommands,
  loadErrorTemplates,
  loadExamples,
  classifyExample,
  errorMatchesAnyTemplate,
  requestExpectsUnknownCommand,
} from './harness.mjs';

test('every JSON file under examples/ parses', async () => {
  const examples = await loadExamples();
  assert.ok(examples.length > 0, 'expected at least one example');
  for (const ex of examples) {
    assert.equal(typeof ex.value, 'object', `${ex.name}: parsed value is not an object`);
    assert.notEqual(ex.value, null, `${ex.name}: parsed value is null`);
  }
});

test('every request example uses a canonical command name', async () => {
  const [examples, commands] = await Promise.all([
    loadExamples(),
    loadCanonicalCommands(),
  ]);
  for (const ex of examples) {
    if (classifyExample(ex) !== 'request') continue;
    const cmd = ex.value.command;
    assert.equal(typeof cmd, 'string', `${ex.name}: command must be a string`);
    // A request paired with an "Unknown command: …" response exists
    // precisely to demonstrate the dispatcher-level unknown-command path,
    // so its command is expected to be outside the canonical set.
    if (requestExpectsUnknownCommand(ex, examples)) continue;
    assert.ok(
      commands.has(cmd),
      `${ex.name}: command "${cmd}" is not in the canonical command set declared in PROTOCOL.md (got: ${[...commands].join(', ')})`,
    );
  }
});

test('every error response example matches an ERRORS.md template', async () => {
  const [examples, templates] = await Promise.all([
    loadExamples(),
    loadErrorTemplates(),
  ]);
  for (const ex of examples) {
    if (classifyExample(ex) !== 'response') continue;
    if (ex.value.status !== 'error') continue;
    const msg = ex.value.error;
    assert.equal(typeof msg, 'string', `${ex.name}: error must be a string`);
    const { matched, template } = errorMatchesAnyTemplate(msg, templates);
    assert.ok(
      matched,
      `${ex.name}: error string ${JSON.stringify(msg)} does not match any template in ERRORS.md`,
    );
    // Surface the matched template in verbose test output for debuggability.
    void template;
  }
});

test('every request example has id/command/context fields', async () => {
  const examples = await loadExamples();
  for (const ex of examples) {
    if (classifyExample(ex) !== 'request') continue;
    const v = ex.value;
    assert.equal(typeof v.id, 'string', `${ex.name}: id must be a string`);
    assert.ok(v.id.length > 0, `${ex.name}: id must be non-empty`);
    assert.equal(typeof v.command, 'string', `${ex.name}: command must be a string`);
    assert.equal(typeof v.context, 'object', `${ex.name}: context must be an object`);
    assert.notEqual(v.context, null, `${ex.name}: context must not be null`);
  }
});

test('every response example has id and status fields', async () => {
  const examples = await loadExamples();
  for (const ex of examples) {
    if (classifyExample(ex) !== 'response') continue;
    const v = ex.value;
    assert.ok(
      typeof v.id === 'string' || v.id === null,
      `${ex.name}: id must be string or null`,
    );
    assert.ok(
      v.status === 'ok' || v.status === 'error',
      `${ex.name}: status must be "ok" or "error"`,
    );
    if (v.status === 'error') {
      assert.equal(typeof v.error, 'string', `${ex.name}: error must be a string when status=error`);
      assert.ok(v.error.length > 0, `${ex.name}: error must be non-empty when status=error`);
    }
  }
});
