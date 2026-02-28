import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  splitting: false,
  clean: true,
  target: 'es2022',
  platform: 'node',
  banner: {
    js: '#!/usr/bin/env node',
  },
  // Do not bundle dependencies -- they'll be in node_modules at runtime.
  // This avoids CJS/ESM interop issues with packages like inquirer/yoctocolors.
  noExternal: [],
  external: [
    'commander',
    'yaml',
    'zod',
    'handlebars',
    'inquirer',
    '@inquirer/prompts',
    'chalk',
    'chokidar',
    'glob',
    'simple-git',
    'fast-glob',
    'diff',
  ],
});
