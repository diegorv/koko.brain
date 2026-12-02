// node scripts/check-bundle.mjs <main.js> [...]
// Checks hand-written or built files against the app's loader rules.
import { readFileSync } from 'node:fs';
import { checkBundle } from './loader-rules.mjs';

const files = process.argv.slice(2);
if (files.length === 0) throw new Error('Pass one or more main.js files');
for (const file of files) checkBundle(readFileSync(file, 'utf8'), file);
console.log(`${files.length} file(s) follow the loader rules`);
