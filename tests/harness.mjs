// Minimal compliance harness for the input-control-protocol spec package.
//
// Uses only Node built-ins (node >= 18). No npm install required.
//
// Responsibilities:
//   1. Parse every JSON file in ../examples.
//   2. Assert every request example's `command` is one of the canonical
//      command names listed in ../PROTOCOL.md.
//   3. Assert every error response's `error` string maps (after placeholder
//      substitution) to a verbatim message documented in ../ERRORS.md.
//
// Exported helpers are consumed by the tests/*.test.js files wired to
// `node --test`, and by scripts/validate-examples.mjs.

import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT  = join(__dirname, '..');
const EXAMPLES  = join(PKG_ROOT, 'examples');
const PROTOCOL  = join(PKG_ROOT, 'PROTOCOL.md');
const ERRORS    = join(PKG_ROOT, 'ERRORS.md');

// --- command set extraction -------------------------------------------------

// The canonical command set is declared in PROTOCOL.md as a single sentence
// that enumerates every command name in backticks:
//   "The canonical command set — enumerated in [COMMANDS.md](./COMMANDS.md) — is:
//    `mouse_move`, `mouse_click`, `scroll`, `type`, `press_key`,
//    `press_shortcut`, `pause`, `sequence`, and the control command `cancel`."
//
// We locate that listing (not the later "Single source of truth" prose, which
// also mentions the phrase) by looking for the specific marker string that
// immediately precedes the inline enumeration.
export async function loadCanonicalCommands() {
  const text = await readFile(PROTOCOL, 'utf8');
  // Locate the enumeration that starts with `mouse_move` inside the
  // "canonical command set" prose. We anchor on the first occurrence of
  // a backticked `mouse_move` in the document, which is the start of the
  // enumeration, then read up to the next paragraph break.
  const anchor = text.indexOf('`mouse_move`');
  if (anchor < 0) {
    throw new Error('PROTOCOL.md: could not find the canonical command enumeration');
  }
  // The enumeration ends with "… the control command `cancel`." — stop scanning
  // immediately after that backtick so we don't pick up incidental backticked
  // words (`params`, `null`, `<name>`, etc.) in the surrounding prose.
  const cancelIdx = text.indexOf('`cancel`', anchor);
  if (cancelIdx < 0) {
    throw new Error('PROTOCOL.md: canonical enumeration missing `cancel`');
  }
  const window = text.slice(anchor, cancelIdx + '`cancel`'.length);
  const names = new Set();
  for (const m of window.matchAll(/`([a-z_]+)`/g)) {
    names.add(m[1]);
  }
  // Defensive sanity check: every expected action command + cancel is present.
  const required = [
    'mouse_move', 'mouse_click', 'scroll', 'type',
    'press_key', 'press_shortcut', 'pause', 'sequence',
    'cancel',
  ];
  for (const r of required) {
    if (!names.has(r)) {
      throw new Error(`PROTOCOL.md canonical command set is missing "${r}"`);
    }
  }
  return names;
}

// --- errors extraction ------------------------------------------------------

// Pull every candidate error-message string from ERRORS.md. We collect text
// both from backticked inline code spans (`...`) and from fenced text blocks.
// Placeholder tokens like <name>, <x>, <y>, <N>, <M>, <detail> appear verbatim
// in the doc; we turn them into wildcards when matching example strings.
export async function loadErrorTemplates() {
  const text = await readFile(ERRORS, 'utf8');
  const candidates = new Set();

  // Inline code spans.
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const s = m[1].trim();
    if (looksLikeErrorMessage(s)) candidates.add(s);
  }
  // Fenced code blocks of type `text` (used for single-line error strings).
  for (const m of text.matchAll(/```text\n([\s\S]*?)```/g)) {
    for (const line of m[1].split('\n')) {
      const s = line.trim();
      if (looksLikeErrorMessage(s)) candidates.add(s);
    }
  }
  return [...candidates];
}

function looksLikeErrorMessage(s) {
  if (!s) return false;
  if (s.length < 4) return false;
  // Must start with a letter; error strings in ERRORS.md do.
  if (!/^[A-Z]/.test(s)) return false;
  // Skip obvious non-messages.
  if (s.startsWith('http')) return false;
  return true;
}

export function templateToRegex(template) {
  // Escape regex metacharacters except our placeholder tokens, then swap
  // each placeholder for `.+?`. We treat the template as anchored.
  const PLACEHOLDERS = ['<name>', '<x>', '<y>', '<N>', '<M>', '<detail>', '<i>', '<index>', '<repr>'];
  let pattern = template;
  // Temporarily substitute placeholders with sentinels before escaping.
  PLACEHOLDERS.forEach((ph, i) => {
    pattern = pattern.split(ph).join(`\u0000${i}\u0000`);
  });
  pattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  PLACEHOLDERS.forEach((_ph, i) => {
    pattern = pattern.split(`\u0000${i}\u0000`).join('.+?');
  });
  return new RegExp(`^${pattern}$`);
}

export function errorMatchesAnyTemplate(errorString, templates) {
  for (const t of templates) {
    if (t === errorString) return { matched: true, template: t };
    try {
      const re = templateToRegex(t);
      if (re.test(errorString)) return { matched: true, template: t };
    } catch {
      // skip malformed template
    }
  }
  return { matched: false, template: null };
}

// --- example loading --------------------------------------------------------

export async function loadExamples() {
  const entries = (await readdir(EXAMPLES)).filter((n) => n.endsWith('.json'));
  entries.sort();
  const out = [];
  for (const name of entries) {
    const full = join(EXAMPLES, name);
    const raw  = await readFile(full, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(`examples/${name}: invalid JSON — ${err.message}`);
    }
    out.push({ name, path: full, value: parsed });
  }
  return out;
}

export function classifyExample(example) {
  const v = example.value;
  if (v && typeof v === 'object' && typeof v.command === 'string') {
    return 'request';
  }
  if (v && typeof v === 'object' && typeof v.status === 'string') {
    return 'response';
  }
  return 'unknown';
}

// A request example whose paired response is an "Unknown command: …"
// error is by construction allowed to carry a non-canonical command name;
// it exists precisely to demonstrate the unknown-command dispatcher path
// documented in PROTOCOL.md and ERRORS.md.
export function pairFor(example, allExamples) {
  if (!example.name.endsWith('_request.json')) return null;
  const responseName = example.name.replace(/_request\.json$/, '_response.json');
  return allExamples.find((e) => e.name === responseName) ?? null;
}

export function requestExpectsUnknownCommand(example, allExamples) {
  const paired = pairFor(example, allExamples);
  if (!paired) return false;
  const r = paired.value;
  return (
    r && r.status === 'error' &&
    typeof r.error === 'string' &&
    r.error.startsWith('Unknown command:')
  );
}

export const PATHS = { PKG_ROOT, EXAMPLES, PROTOCOL, ERRORS };
export { basename };
