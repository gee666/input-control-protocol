#!/usr/bin/env node
// scripts/validate-examples.mjs
//
// Standalone validator for the input-control-protocol example pairs.
// Exits 0 on success, 1 on any validation failure. Uses only Node built-ins.
//
// Equivalent in coverage to `node --test ./tests/*.test.js` but presents a
// compact per-file report. Intended for CI pipelines that prefer a plain
// script over node:test output.

import {
  loadCanonicalCommands,
  loadErrorTemplates,
  loadExamples,
  classifyExample,
  errorMatchesAnyTemplate,
  requestExpectsUnknownCommand,
} from '../tests/harness.mjs';

const failures = [];

function fail(msg) {
  failures.push(msg);
  console.error(`  ✗ ${msg}`);
}

async function main() {
  console.log('input-control-protocol: validating examples …');

  const [examples, commands, templates] = await Promise.all([
    loadExamples(),
    loadCanonicalCommands(),
    loadErrorTemplates(),
  ]);

  console.log(`  • ${examples.length} example file(s)`);
  console.log(`  • ${commands.size} canonical command names`);
  console.log(`  • ${templates.length} error template(s) extracted from ERRORS.md`);

  for (const ex of examples) {
    const kind = classifyExample(ex);
    const v = ex.value;
    if (kind === 'request') {
      if (typeof v.id !== 'string' || v.id.length === 0) {
        fail(`${ex.name}: request id must be a non-empty string`);
      }
      if (typeof v.command !== 'string') {
        fail(`${ex.name}: request command must be a string`);
      } else if (!commands.has(v.command) && !requestExpectsUnknownCommand(ex, examples)) {
        fail(`${ex.name}: command "${v.command}" is not in the canonical command set`);
      }
      if (v.context === null || typeof v.context !== 'object') {
        fail(`${ex.name}: context must be an object`);
      }
    } else if (kind === 'response') {
      if (!(typeof v.id === 'string' || v.id === null)) {
        fail(`${ex.name}: response id must be string or null`);
      }
      if (v.status !== 'ok' && v.status !== 'error') {
        fail(`${ex.name}: response status must be "ok" or "error"`);
      }
      if (v.status === 'error') {
        if (typeof v.error !== 'string' || v.error.length === 0) {
          fail(`${ex.name}: error message must be a non-empty string`);
        } else {
          const { matched } = errorMatchesAnyTemplate(v.error, templates);
          if (!matched) {
            fail(`${ex.name}: error ${JSON.stringify(v.error)} is not in ERRORS.md`);
          }
        }
      }
    } else {
      fail(`${ex.name}: could not classify as request or response`);
    }
  }

  if (failures.length === 0) {
    console.log(`\n✔ OK — all ${examples.length} example(s) pass`);
    process.exit(0);
  } else {
    console.error(`\n✗ FAIL — ${failures.length} issue(s) found`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`validate-examples: ${err.stack || err.message}`);
  process.exit(2);
});
