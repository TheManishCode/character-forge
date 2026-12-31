#!/usr/bin/env node
/** Bundles scripts/fit-check.ts (and three, and our core) into /tmp/fit.mjs. */
import { rolldown } from '/home/sandbox/node_modules/rolldown/dist/index.mjs';

const bundle = await rolldown({ input: new URL('./fit-check.ts', import.meta.url).pathname });
await bundle.write({ file: '/tmp/fit.mjs', format: 'esm' });
await bundle.close();
process.stderr.write('bundled to /tmp/fit.mjs\n');
