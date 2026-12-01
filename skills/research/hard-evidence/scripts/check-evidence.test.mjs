import assert from 'node:assert/strict';
import test from 'node:test';
import { containsQuote } from './check-evidence.mjs';

const page = `However, when the user doesn\u2019t consent, no data is transferred to Google at all
\u2013 not even the consent status. A well-known fact. Stored in metadata. The value applies.
In neither case is a rewrite required.`;

test('matches across quote, dash, and line-break styles', () => {
  assert.ok(containsQuote(page, "the user doesn't consent"));
  assert.ok(containsQuote(page, 'at all -- not even the consent status.'));
  assert.ok(containsQuote(page, 'at all \u2014 not even'));
  assert.ok(containsQuote(page, 'well-known fact'));
});

test('skips text at "...", "\u2026", and "[\u2026]" but keeps order', () => {
  assert.ok(containsQuote(page, 'Stored in metadata ... rewrite required'));
  assert.ok(containsQuote(page, 'Stored in metadata. [\u2026] In neither case is a rewrite required.'));
  assert.ok(containsQuote(page, 'Stored in metadata. [...] In neither case'));
  assert.ok(!containsQuote(page, 'In neither case [\u2026] Stored in metadata'));
});

test('rejects words that are not on the page', () => {
  assert.ok(!containsQuote(page, 'no data is ever collected'));
});
