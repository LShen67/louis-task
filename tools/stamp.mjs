// Writes the list of the app's files, each with its fingerprint, into sw.js. Run it after changing any file:
//   node tools/stamp.mjs            update sw.js
//   node tools/stamp.mjs --check    only say whether sw.js is up to date (exit code 1 when it is not)
// Devices that have the app fetch a new version when sw.js changes, and use it only when every file on the list
// arrived and matches its fingerprint. `node --test tests/` fails when this was forgotten.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const START = '// ---- written by tools/stamp.mjs, do not edit by hand ----';
const END = '// ---- end of the written part ----';

function walk(root, dir, keep) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return walk(root, path, keep);
    return keep.test(entry.name) ? [path] : [];
  });
}

/** Every file the app needs, in a fixed order. */
export function appFiles(root) {
  return [
    'index.html', 'manifest.webmanifest',
    ...walk(root, 'css', /\.css$/), ...walk(root, 'js', /\.js$/),
    ...walk(root, 'fonts', /\.woff2$/), ...walk(root, 'icons', /\.(png|svg)$/),
  ].sort();
}

/** What sw.js should say for the files as they are now. */
export function stamped(root) {
  const lines = appFiles(root).map((path) => [path, createHash('sha256').update(readFileSync(join(root, path))).digest('hex')]);
  const version = createHash('sha256').update(lines.map((x) => x.join(':')).join('\n')).digest('hex').slice(0, 12);
  const sw = readFileSync(join(root, 'sw.js'), 'utf8');
  const from = sw.indexOf(START);
  const to = sw.indexOf(END);
  if (from < 0 || to < from) throw new Error('sw.js has lost the lines that mark the written part');
  const block = `${START}\nconst VERSION = '${version}';\nconst FILES = {\n${lines.map(([p, h]) => `  '${p}': '${h}',`).join('\n')}\n};\n`;
  const text = sw.slice(0, from) + block + sw.slice(to);
  return { version, text, current: text === sw };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--')) || join(dirname(fileURLToPath(import.meta.url)), '..');
  const { version, text, current } = stamped(root);
  if (args.includes('--check')) {
    console.log(current ? `sw.js is up to date (${version}).` : 'sw.js is out of date. Run: node tools/stamp.mjs');
    process.exitCode = current ? 0 : 1;
  } else {
    if (!current) writeFileSync(join(root, 'sw.js'), text);
    console.log(current ? `sw.js was already up to date (${version}).` : `sw.js now holds version ${version}.`);
  }
}
