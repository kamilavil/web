// Regenerates every public page from content.json with the same code the admin uses.
// Run from the repo root: node tools/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { buildSite } from '../admin/cms.js';

const content = JSON.parse(readFileSync('content.json', 'utf8'));
const files = buildSite(content, { date: new Date().toISOString().slice(0, 10) });
for (const [path, text] of Object.entries(files)) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
console.log(Object.keys(files).join('\n'));
