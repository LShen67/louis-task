// The service worker's list of files, against the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stamped, appFiles } from '../tools/stamp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('sw: the list and fingerprints in sw.js match the files (if not, run: node tools/stamp.mjs)', () => {
  assert.ok(stamped(root).current, 'sw.js is out of date: run "node tools/stamp.mjs"');
});

test('sw: every module the code imports, and every file index.html asks for, is on the list', () => {
  const files = appFiles(root);
  for (const file of files.filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(join(root, file), 'utf8');
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)'(\.{1,2}\/[^']+\.js)'/g)) {
      const path = posix.normalize(posix.join(posix.dirname(file), m[1]));
      assert.ok(files.includes(path), `${file} imports ${path}`);
    }
  }
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(files.includes(m[1]), `index.html asks for ${m[1]}`);
});
