#!/usr/bin/env node
/** Bundles scripts/export-ours.ts (and three, and our core) into /tmp/ours.mjs. */
import { rolldown } from '/home/sandbox/node_modules/rolldown/dist/index.mjs';

const bundle = await rolldown({ input: new URL('./export-ours.ts', import.meta.url).pathname });
await bundle.write({ file: '/tmp/ours.mjs', format: 'esm' });
await bundle.close();
process.stderr.write('bundled to /tmp/ours.mjs\n');
