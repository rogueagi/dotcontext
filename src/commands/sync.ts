import { join } from 'node:path';
import { watch } from 'chokidar';
import { logger } from '../utils/logger.js';
import { fileExists } from '../utils/file-io.js';
import { compileCommand } from './compile.js';

export async function syncCommand(): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  if (!(await fileExists(contextDir))) {
    logger.error('.context/ directory not found.');
    logger.info('Run `dotcontext init` to create it.');
    process.exitCode = 1;
    return;
  }

  // Initial compile
  logger.info('Running initial compile...');
  await compileCommand({});

  logger.info(`\nWatching .context/ for changes... (Ctrl+C to stop)\n`);

  let compiling = false;
  const watcher = watch(join(contextDir, '**/*.{yaml,yml}'), {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
  });

  const recompile = async (path: string) => {
    if (compiling) return;
    compiling = true;
    logger.info(`\nChange detected: ${path}`);
    logger.info('Recompiling...\n');
    try {
      await compileCommand({});
    } catch (err) {
      logger.error(`Compile failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    compiling = false;
  };

  watcher.on('change', recompile);
  watcher.on('add', recompile);
  watcher.on('unlink', recompile);

  // Keep the process alive
  process.on('SIGINT', () => {
    logger.info('\nStopping watch...');
    watcher.close();
    process.exit(0);
  });
}
