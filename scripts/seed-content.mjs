import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createInitialState } from '../server/git-store.mjs';

// Generates a seed for a PRIVATE content repository. Never pushes or creates
// remote resources, and never overwrites an existing content document.
const directory = resolve(process.argv[2] || '.context/content-seed');
await mkdir(directory, { recursive: true, mode: 0o700 });
await writeFile(join(directory, 'state.json'), JSON.stringify(createInitialState(), null, 2) + '\n', { flag: 'wx', mode: 0o600 });
console.log(`Created initial content in ${directory}. Keep its repository private.`);
