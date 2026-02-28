import { Command } from 'commander';
import { initCommand } from './commands/init.js';
import { compileCommand } from './commands/compile.js';
import { syncCommand } from './commands/sync.js';
import { validateCommand } from './commands/validate.js';
import { migrateCommand } from './commands/migrate.js';
import { diffCommand } from './commands/diff.js';
import { scanCommand } from './commands/scan.js';
import { addCommand } from './commands/add.js';

export function run(): void {
  const program = new Command();

  program
    .name('dotcontext')
    .description('One context. Every AI tool.')
    .version('0.1.0');

  program
    .command('init')
    .description('Interactive project setup -- creates .context/ directory')
    .option('--scan', 'Auto-detect project settings from codebase')
    .action(async (options) => {
      await initCommand(options);
    });

  program
    .command('compile')
    .description('Compile .context/ to tool-specific configuration files')
    .option('--tools <tools>', 'Comma-separated list of tools (e.g., cursor,claude,copilot)')
    .option('--output-dir <dir>', 'Output directory', '.')
    .action(async (options) => {
      await compileCommand(options);
    });

  program
    .command('sync')
    .description('Watch .context/ for changes and recompile automatically')
    .action(async () => {
      await syncCommand();
    });

  program
    .command('validate')
    .description('Validate .context/ files against schemas')
    .action(async () => {
      await validateCommand();
    });

  program
    .command('migrate')
    .description('Import existing rule files (.cursorrules, CLAUDE.md, etc.) into .context/')
    .action(async () => {
      await migrateCommand();
    });

  program
    .command('diff')
    .description('Show what compile would change (dry run)')
    .action(async () => {
      await diffCommand();
    });

  program
    .command('scan')
    .description('Scan codebase and suggest .context/ additions')
    .argument('[path]', 'Project directory to scan (defaults to cwd)')
    .option('--output', 'Write scan results to .context/ files')
    .option('--merge', 'Merge scan results with existing .context/ files')
    .action(async (path, options) => {
      await scanCommand(path, options);
    });

  program
    .command('add <type>')
    .description('Add a learning or decision interactively')
    .action(async (type) => {
      await addCommand(type);
    });

  program.parse();
}
