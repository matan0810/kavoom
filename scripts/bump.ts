// Prepares a release: bumps the version in package.json and package-lock.json (the only
// places it lives) and turns the Unreleased notes in CHANGELOG.md into a section dated today.
//
//   npm run bump -- patch|minor|major

import { readFile, writeFile } from 'node:fs/promises';
import pkg from '../package.json' with { type: 'json' };
import { BUMPS, applyRelease, nextVersion } from './changelog.ts';

const bump = BUMPS.find((b) => b === process.argv[2]);
if (!bump) {
  console.error(`Usage: npm run bump -- ${BUMPS.join('|')}`);
  process.exit(1);
}

const root = new URL('../', import.meta.url);
const read = (file: string) => readFile(new URL(file, root), 'utf8');

// The version is swapped in the text itself, so the rest of each file stays as it is.
async function setVersion(file: string, from: string, to: string, places: number) {
  const parts = (await read(file)).split(`"version": "${from}"`);
  if (parts.length <= places) throw new Error(`${file} does not say version ${from}`);
  const head = parts.slice(0, places + 1).join(`"version": "${to}"`);
  const rest = parts.slice(places + 1);
  await writeFile(new URL(file, root), [head, ...rest].join(`"version": "${from}"`));
}

const version = nextVersion(pkg.version, bump);
const today = new Date().toISOString().slice(0, 10);
const changelogUrl = new URL('CHANGELOG.md', root);
const changelog = applyRelease(await readFile(changelogUrl, 'utf8'), version, today);

await writeFile(changelogUrl, changelog);
await setVersion('package.json', pkg.version, version, 1);
await setVersion('package-lock.json', pkg.version, version, 2); // its own and the root package's
console.log(`Version ${version}, dated ${today}. Commit it as "Release v${version}".`);
