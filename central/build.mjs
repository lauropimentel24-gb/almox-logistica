import { build } from 'esbuild';
await build({
  entryPoints: ['server.js'],
  platform: 'node',
  format: 'esm',
  bundle: true,
  target: 'node24',
  outfile: 'almox.mjs',
  alias: { 'expo-sqlite': './sqlite.js' },
});
await build({
  entryPoints: ['ui.js'],
  bundle: true,
  minify: true,
  legalComments: 'external',
  outfile: 'public/app.js',
});
