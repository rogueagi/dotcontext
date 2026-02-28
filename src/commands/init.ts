import { join, basename } from 'node:path';
import { input, select } from '@inquirer/prompts';
import { logger } from '../utils/logger.js';
import { writeYamlFile, fileExists, ensureDir } from '../utils/file-io.js';

interface InitOptions {
  scan?: boolean;
}

/**
 * Language-specific convention defaults.
 */
function getDefaultConventions(language: string): Record<string, unknown> {
  const base: Record<string, unknown> = {
    code_style: [],
    naming: {},
    forbidden: [],
  };

  switch (language.toLowerCase()) {
    case 'typescript':
      return {
        code_style: [
          { rule: 'Use strict TypeScript -- avoid `any` types' },
          { rule: 'Prefer `interface` over `type` for object shapes' },
          { rule: 'Use `const` assertions for literal types' },
          { rule: 'Enable strict mode in tsconfig.json' },
        ],
        naming: {
          files: 'kebab-case',
          functions: 'camelCase',
          classes: 'PascalCase',
          types: 'PascalCase',
          constants: 'UPPER_SNAKE_CASE',
          variables: 'camelCase',
        },
        forbidden: [
          { pattern: 'any', use_instead: 'unknown or a specific type' },
          { pattern: 'var', use_instead: 'const or let' },
          { pattern: '@ts-ignore', use_instead: '@ts-expect-error with explanation' },
        ],
      };

    case 'javascript':
      return {
        code_style: [
          { rule: 'Use ES modules (import/export)' },
          { rule: 'Prefer arrow functions for callbacks' },
          { rule: 'Use template literals over string concatenation' },
        ],
        naming: {
          files: 'kebab-case',
          functions: 'camelCase',
          classes: 'PascalCase',
          constants: 'UPPER_SNAKE_CASE',
          variables: 'camelCase',
        },
        forbidden: [
          { pattern: 'var', use_instead: 'const or let' },
          { pattern: 'eval()', use_instead: 'safer alternatives' },
        ],
      };

    case 'python':
      return {
        code_style: [
          { rule: 'Follow PEP 8 style guide' },
          { rule: 'Use type hints for function signatures' },
          { rule: 'Use f-strings for string formatting' },
          { rule: 'Use pathlib over os.path' },
        ],
        naming: {
          files: 'snake_case',
          functions: 'snake_case',
          classes: 'PascalCase',
          constants: 'UPPER_SNAKE_CASE',
          variables: 'snake_case',
        },
        forbidden: [
          { pattern: 'from module import *', use_instead: 'explicit imports' },
          { pattern: 'mutable default arguments', use_instead: 'None with conditional' },
        ],
      };

    case 'go':
      return {
        code_style: [
          { rule: 'Follow Effective Go guidelines' },
          { rule: 'Use gofmt for formatting' },
          { rule: 'Handle all errors explicitly' },
          { rule: 'Keep interfaces small' },
        ],
        naming: {
          files: 'snake_case',
          functions: 'PascalCase for exported, camelCase for unexported',
          types: 'PascalCase',
          variables: 'camelCase',
          packages: 'lowercase single word',
        },
        forbidden: [
          { pattern: 'panic() in library code', use_instead: 'return error' },
          { pattern: 'init() functions', use_instead: 'explicit initialization' },
        ],
      };

    case 'rust':
      return {
        code_style: [
          { rule: 'Follow Rust API Guidelines' },
          { rule: 'Use clippy and rustfmt' },
          { rule: 'Prefer Result over panic' },
          { rule: 'Use derive macros where applicable' },
        ],
        naming: {
          files: 'snake_case',
          functions: 'snake_case',
          types: 'PascalCase',
          constants: 'UPPER_SNAKE_CASE',
          variables: 'snake_case',
          modules: 'snake_case',
        },
        forbidden: [
          { pattern: 'unwrap() in production code', use_instead: 'proper error handling with ? or match' },
          { pattern: 'unsafe without comment', use_instead: 'safe abstractions with safety comments' },
        ],
      };

    case 'java':
      return {
        code_style: [
          { rule: 'Follow Google Java Style Guide' },
          { rule: 'Use meaningful variable names' },
          { rule: 'Prefer composition over inheritance' },
          { rule: 'Use Optional instead of null' },
        ],
        naming: {
          files: 'PascalCase (matches class name)',
          functions: 'camelCase',
          classes: 'PascalCase',
          constants: 'UPPER_SNAKE_CASE',
          variables: 'camelCase',
          packages: 'lowercase',
        },
        forbidden: [
          { pattern: 'System.out.println for logging', use_instead: 'SLF4J or Log4j' },
          { pattern: 'raw types', use_instead: 'parameterized types' },
        ],
      };

    default:
      return base;
  }
}

export async function initCommand(options: InitOptions): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  // Check if .context/ already exists
  if (await fileExists(contextDir)) {
    logger.warn('.context/ directory already exists.');
    const overwrite = await select({
      message: 'What would you like to do?',
      choices: [
        { name: 'Overwrite existing files', value: 'overwrite' },
        { name: 'Cancel', value: 'cancel' },
      ],
    });

    if (overwrite === 'cancel') {
      logger.info('Init cancelled.');
      return;
    }
  }

  logger.info('Initializing .context/ for your project...\n');

  // Gather project information
  const projectName = await input({
    message: 'Project name:',
    default: basename(cwd),
  });

  const description = await input({
    message: 'Project description (optional):',
    default: '',
  });

  const language = await select({
    message: 'Primary language:',
    choices: [
      { name: 'TypeScript', value: 'TypeScript' },
      { name: 'JavaScript', value: 'JavaScript' },
      { name: 'Python', value: 'Python' },
      { name: 'Go', value: 'Go' },
      { name: 'Rust', value: 'Rust' },
      { name: 'Java', value: 'Java' },
      { name: 'Other', value: 'Other' },
    ],
  });

  let languageValue = language;
  if (language === 'Other') {
    languageValue = await input({
      message: 'Enter the language:',
    });
  }

  const runtime = await input({
    message: 'Runtime (e.g., Node.js, Bun, Deno, CPython, JVM):',
    default: '',
  });

  const framework = await input({
    message: 'Framework (e.g., Next.js, Express, Django, Spring):',
    default: '',
  });

  const packageManager = await input({
    message: 'Package manager (e.g., npm, pnpm, yarn, pip, cargo):',
    default: '',
  });

  const database = await input({
    message: 'Database (optional, e.g., PostgreSQL, MongoDB, SQLite):',
    default: '',
  });

  const styling = await input({
    message: 'Styling (optional, e.g., Tailwind CSS, CSS Modules, styled-components):',
    default: '',
  });

  const testing = await input({
    message: 'Testing framework (optional, e.g., Vitest, Jest, Pytest):',
    default: '',
  });

  const deployment = await input({
    message: 'Deployment target (optional, e.g., Vercel, AWS, Docker):',
    default: '',
  });

  // Build project data
  const stack: Record<string, string> = {};
  if (languageValue) stack.language = languageValue;
  if (runtime) stack.runtime = runtime;
  if (framework) stack.framework = framework;
  if (packageManager) stack.package_manager = packageManager;
  if (database) stack.database = database;
  if (styling) stack.styling = styling;
  if (testing) stack.testing = testing;
  if (deployment) stack.deployment = deployment;

  const projectData: Record<string, unknown> = {
    name: projectName,
  };
  if (description) projectData.description = description;
  if (Object.keys(stack).length > 0) projectData.stack = stack;

  // Get language-specific conventions
  const conventions = getDefaultConventions(languageValue);

  // Architecture template
  const architecture: Record<string, unknown> = {
    overview: '',
    decisions: [],
    boundaries: [],
  };

  // Learnings template
  const learnings: Record<string, unknown> = {
    learnings: [],
  };

  // Workflows template
  const workflows: Record<string, unknown> = {
    workflows: [],
    commands: {},
  };

  // Glossary template
  const glossary: Record<string, unknown> = {
    terms: [],
  };

  // Create .context/ directory and write all files
  await ensureDir(contextDir);

  await writeYamlFile(join(contextDir, 'project.yaml'), projectData);
  logger.success('Created .context/project.yaml');

  await writeYamlFile(join(contextDir, 'conventions.yaml'), conventions);
  logger.success('Created .context/conventions.yaml');

  await writeYamlFile(join(contextDir, 'architecture.yaml'), architecture);
  logger.success('Created .context/architecture.yaml');

  await writeYamlFile(join(contextDir, 'learnings.yaml'), learnings);
  logger.success('Created .context/learnings.yaml');

  await writeYamlFile(join(contextDir, 'workflows.yaml'), workflows);
  logger.success('Created .context/workflows.yaml');

  await writeYamlFile(join(contextDir, 'glossary.yaml'), glossary);
  logger.success('Created .context/glossary.yaml');

  console.log('');
  logger.success('Initialized .context/ successfully!');
  logger.info('Next steps:');
  logger.info('  1. Edit the YAML files in .context/ to describe your project');
  logger.info('  2. Run `dotcontext compile` to generate tool-specific configs');
  logger.info('  3. Run `dotcontext validate` to check your files');

  // If --scan flag was passed, run scan and merge results
  if (options.scan) {
    console.log('');
    logger.info('Running codebase scan...');
    try {
      const { scanCommand } = await import('./scan.js');
      await scanCommand();
    } catch {
      logger.warn('Scan is not yet fully implemented. You can run `dotcontext scan` later.');
    }
  }
}
