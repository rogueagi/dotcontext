import { resolve, join } from 'node:path';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { writeYamlFile, fileExists, ensureDir } from '../utils/file-io.js';
import { scan, type ScanResult } from '../scanner/index.js';

export interface ScanCommandOptions {
  output?: boolean;
  merge?: boolean;
  path?: string;
}

function printSection(title: string): void {
  console.log();
  console.log(chalk.bold.underline(title));
}

function printKeyValue(key: string, value: string | undefined | null, indent = 2): void {
  if (!value) return;
  const padding = ' '.repeat(indent);
  console.log(`${padding}${chalk.cyan(key)}: ${value}`);
}

function printResult(result: ScanResult): void {
  const { project, conventions, workflows, suggestions } = result;

  // --- Project ---
  printSection('Project');
  printKeyValue('Name', project.name);
  printKeyValue('Description', project.description);
  printKeyValue('Version', project.version);

  // Stack
  if (project.stack && Object.keys(project.stack).length > 0) {
    console.log();
    console.log(chalk.bold('  Tech Stack'));
    for (const [key, value] of Object.entries(project.stack)) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      printKeyValue(label, value as string, 4);
    }
  }

  // Structure
  if (project.structure && Object.keys(project.structure).length > 0) {
    console.log();
    console.log(chalk.bold('  Directory Structure'));
    const entries = Object.entries(project.structure);
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    for (const [dir, purpose] of entries) {
      console.log(`    ${chalk.yellow(dir + '/')} ${chalk.gray(purpose)}`);
    }
  }

  // Key files
  if (project.key_files && project.key_files.length > 0) {
    console.log();
    console.log(chalk.bold('  Key Files'));
    for (const kf of project.key_files) {
      console.log(`    ${chalk.gray('-')} ${chalk.white(kf.path)} ${chalk.gray(`(${kf.purpose})`)}`);
    }
  }

  // --- Conventions ---
  if (Object.keys(conventions).length > 0) {
    printSection('Conventions');

    if (conventions.code_style && conventions.code_style.length > 0) {
      console.log(chalk.bold('  Code Style'));
      for (const rule of conventions.code_style) {
        console.log(`    ${chalk.gray('-')} ${rule.rule}`);
      }
    }

    if (conventions.patterns && Object.keys(conventions.patterns).length > 0) {
      console.log();
      console.log(chalk.bold('  Detected Patterns'));
      for (const [, value] of Object.entries(conventions.patterns)) {
        console.log(`    ${chalk.gray('-')} ${value}`);
      }
    }
  }

  // --- Workflows ---
  if (workflows.commands && Object.keys(workflows.commands).length > 0) {
    printSection('Workflows');
    console.log(chalk.bold('  Scripts / Commands'));
    for (const [name, cmd] of Object.entries(workflows.commands)) {
      console.log(`    ${chalk.green(name)}: ${chalk.gray(cmd)}`);
    }
  }

  // --- Suggestions ---
  if (suggestions.length > 0) {
    printSection('Suggestions');
    for (const suggestion of suggestions) {
      console.log(`  ${chalk.yellow('>')} ${suggestion}`);
    }
  }

  console.log();
}

async function mergeWithExisting(
  filePath: string,
  newData: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!(await fileExists(filePath))) {
    return newData;
  }

  try {
    const { readYamlFile } = await import('../utils/file-io.js');
    const parsed = (await readYamlFile(filePath)) as Record<string, unknown>;

    if (!parsed || typeof parsed !== 'object') {
      return newData;
    }

    // Deep merge: new data fills in gaps but doesn't overwrite existing values
    return deepMerge(parsed, newData);
  } catch {
    return newData;
  }
}

function deepMerge(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...existing };

  for (const [key, value] of Object.entries(incoming)) {
    if (!(key in result) || result[key] === undefined || result[key] === null) {
      // Key doesn't exist in existing -- add it
      result[key] = value;
    } else if (
      typeof result[key] === 'object' &&
      typeof value === 'object' &&
      !Array.isArray(result[key]) &&
      !Array.isArray(value) &&
      result[key] !== null &&
      value !== null
    ) {
      // Both are objects -- recurse
      result[key] = deepMerge(
        result[key] as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    }
    // If key exists in existing and it's not an object merge, keep existing
  }

  return result;
}

async function writeOutput(
  result: ScanResult,
  projectRoot: string,
  merge: boolean,
): Promise<void> {
  const contextDir = join(projectRoot, '.context');
  await ensureDir(contextDir);

  // Write project.yaml
  const projectData: Record<string, unknown> = {};
  if (result.project.name) projectData.name = result.project.name;
  if (result.project.description) projectData.description = result.project.description;
  if (result.project.version) projectData.version = result.project.version;
  if (result.project.stack) projectData.stack = result.project.stack;
  if (result.project.structure) projectData.structure = result.project.structure;
  if (result.project.key_files) projectData.key_files = result.project.key_files;

  const projectPath = join(contextDir, 'project.yaml');
  const projectOut = merge ? await mergeWithExisting(projectPath, projectData) : projectData;
  await writeYamlFile(projectPath, projectOut);
  logger.success(`Written ${projectPath}`);

  // Write conventions.yaml if we have data
  if (Object.keys(result.conventions).length > 0) {
    const conventionsPath = join(contextDir, 'conventions.yaml');
    const conventionsData = result.conventions as Record<string, unknown>;
    const conventionsOut = merge
      ? await mergeWithExisting(conventionsPath, conventionsData)
      : conventionsData;
    await writeYamlFile(conventionsPath, conventionsOut);
    logger.success(`Written ${conventionsPath}`);
  }

  // Write workflows.yaml if we have data
  if (Object.keys(result.workflows).length > 0) {
    const workflowsPath = join(contextDir, 'workflows.yaml');
    const workflowsData = result.workflows as Record<string, unknown>;
    const workflowsOut = merge
      ? await mergeWithExisting(workflowsPath, workflowsData)
      : workflowsData;
    await writeYamlFile(workflowsPath, workflowsOut);
    logger.success(`Written ${workflowsPath}`);
  }
}

/**
 * Scan command entry point.
 * Can be called with no arguments (from CLI stub) or with path + options.
 */
export async function scanCommand(
  pathOrOptions?: string | ScanCommandOptions,
  maybeOptions?: ScanCommandOptions,
): Promise<void> {
  // Normalize arguments -- support both (path, options) and (options) and () signatures
  let projectPath: string | undefined;
  let options: ScanCommandOptions = {};

  if (typeof pathOrOptions === 'string') {
    projectPath = pathOrOptions;
    options = maybeOptions ?? {};
  } else if (typeof pathOrOptions === 'object') {
    options = pathOrOptions;
    projectPath = options.path;
  }

  const projectRoot = resolve(projectPath ?? process.cwd());

  console.log();
  console.log(chalk.bold('Scanning project at'), chalk.cyan(projectRoot), chalk.bold('...'));

  const startTime = Date.now();
  let result: ScanResult;

  try {
    result = await scan(projectRoot);
  } catch (err) {
    logger.error(`Scan failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(chalk.gray(`  Scan completed in ${elapsed}s`));

  // Print results
  printResult(result);

  // Write output if --output or --merge
  if (options.output || options.merge) {
    try {
      await writeOutput(result, projectRoot, options.merge ?? false);
      console.log();
      if (options.merge) {
        logger.success('Scan results merged into .context/ files.');
      } else {
        logger.success('Scan results written to .context/ files.');
      }
    } catch (err) {
      logger.error(
        `Failed to write output: ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exitCode = 1;
    }
  } else {
    console.log(chalk.gray('  Use --output to write results to .context/ files,'));
    console.log(chalk.gray('  or --merge to merge with existing .context/ files.'));
    console.log();
  }
}
