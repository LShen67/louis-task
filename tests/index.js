// Entry point for `node --test tests/` (and `npm test`).
// Node treats `tests/` as one module path, so this file loads every engine test in this folder.
// The browser tests in tests/e2e/ are separate scripts and are not loaded here.

import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here).filter((name) => name.endsWith('.test.mjs')).sort();
for (const name of files) {
  await import(pathToFileURL(join(here, name)).href);
}
