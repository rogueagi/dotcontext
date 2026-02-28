import { join } from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { logger } from '../utils/logger.js';
import { fileExists, readFile } from '../utils/file-io.js';
import { loadContext } from './compile.js';
import { getEnabledGenerators } from '../generators/index.js';

export async function diffCommand(): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  if (!(await fileExists(contextDir))) {
    logger.error('.context/ directory not found.');
    logger.info('Run `dotcontext init` to create it.');
    process.exitCode = 1;
    return;
  }

  let context;
  try {
    context = await loadContext(contextDir);
  } catch (err) {
    logger.error(`Failed to load context: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
  }

  const generators = getEnabledGenerators();
  const results = generators.map((gen) => {
    try {
      return { name: gen.name, outputs: gen.generate(context) };
    } catch {
      return { name: gen.name, outputs: [] };
    }
  });

  let hasChanges = false;

  for (const result of results) {
    for (const output of result.outputs) {
      const outPath = join(cwd, output.path);
      let existing = '';
      try {
        if (await fileExists(outPath)) {
          existing = await readFile(outPath);
        }
      } catch { /* file doesn't exist */ }

      if (existing === output.content) continue;

      hasChanges = true;
      if (!existing) {
        logger.info(`\n+ NEW: ${output.path}`);
        // Show first 20 lines of new content
        const preview = output.content.split('\n').slice(0, 20).join('\n');
        console.log(preview);
        if (output.content.split('\n').length > 20) console.log('  ...(truncated)');
      } else {
        const patch = createTwoFilesPatch(
          output.path, output.path,
          existing, output.content,
          'current', 'generated'
        );
        console.log(patch);
      }
    }
  }

  if (!hasChanges) {
    logger.success('All generated files are up to date.');
  } else {
    console.log('');
    logger.info('Run `dotcontext compile` to apply these changes.');
  }
}
