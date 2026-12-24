// Every text exists in Hebrew and in English. That the interface asks only for texts that
// exist, with the values they need, is checked by the compiler (StringKey, Translate).

import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, STRINGS } from '../src/i18n/strings.ts';

test('every text has words in both languages', () => {
  const texts = Object.entries<unknown>(STRINGS);
  assert.ok(texts.length > 100);
  for (const [key, entry] of texts) {
    const text = typeof entry === 'function' ? entry(1, 2, 3) : entry;
    assert.deepEqual(Object.keys(text).sort(), [...LANGS].sort(), key);
    for (const lang of LANGS) assert.match(text[lang], /\S/, `${key} in ${lang}`);
  }
});
