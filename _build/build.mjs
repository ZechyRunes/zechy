// Bundles the audited signing library and the parts of three.js the scene uses. Run: node _build/build.mjs
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
await Promise.all(['btc', 'three', 'qr'].map((n) => build({ entryPoints: [path.join(here, n + '.src.js')], outfile: path.join(here, '../client/vendor', n + '.js'), bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'inline' })));
console.log('built');
