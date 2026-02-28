import { join } from 'node:path';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { writeYamlFile, ensureDir } from '../utils/file-io.js';
import { getParsers, detectExistingRuleFiles } from '../parser/index.js';
import type { ContextData } from '../schema/context.schema.js';

/**
 * Deep-merge two partial ContextData objects.
 * Later values fill gaps but do not overwrite existing data.
 * Arrays are concatenated. Objects are recursively merged.
 */
function mergeContextData(
  base: Partial<ContextData>,
  incoming: Partial<ContextData>,
): Partial<ContextData> {
  const result: Partial<ContextData> = { ...base };

  // Merge project
  if (incoming.project) {
    if (!result.project) {
      result.project = { ...incoming.project };
    } else {
      // Fill in missing project fields
      if (!result.project.name || result.project.name === 'Untitled Project') {
        if (incoming.project.name && incoming.project.name !== 'Untitled Project') {
          result.project.name = incoming.project.name;
        }
      }
      if (!result.project.description && incoming.project.description) {
        result.project.description = incoming.project.description;
      }
      if (!result.project.version && incoming.project.version) {
        result.project.version = incoming.project.version;
      }
      // Merge stack
      if (incoming.project.stack) {
        result.project.stack = {
          ...incoming.project.stack,
          ...result.project.stack,
        };
      }
      // Merge structure
      if (incoming.project.structure) {
        result.project.structure = {
          ...incoming.project.structure,
          ...result.project.structure,
        };
      }
      // Concatenate key_files (deduplicate by path)
      if (incoming.project.key_files) {
        const existing = result.project.key_files || [];
        const existingPaths = new Set(existing.map((f) => f.path));
        const newFiles = incoming.project.key_files.filter(
          (f) => !existingPaths.has(f.path),
        );
        result.project.key_files = [...existing, ...newFiles];
      }
    }
  }

  // Merge conventions
  if (incoming.conventions) {
    if (!result.conventions) {
      result.conventions = { ...incoming.conventions };
    } else {
      // Concatenate code_style arrays (deduplicate by rule text)
      if (incoming.conventions.code_style) {
        const existing = result.conventions.code_style || [];
        const existingRules = new Set(existing.map((r) => r.rule));
        const newRules = incoming.conventions.code_style.filter(
          (r) => !existingRules.has(r.rule),
        );
        result.conventions.code_style = [...existing, ...newRules];
      }
      // Merge naming (existing wins)
      if (incoming.conventions.naming) {
        result.conventions.naming = {
          ...incoming.conventions.naming,
          ...result.conventions.naming,
        };
      }
      // Merge patterns (existing wins)
      if (incoming.conventions.patterns) {
        result.conventions.patterns = {
          ...incoming.conventions.patterns,
          ...result.conventions.patterns,
        };
      }
      // Concatenate forbidden arrays (deduplicate by pattern)
      if (incoming.conventions.forbidden) {
        const existing = result.conventions.forbidden || [];
        const existingPatterns = new Set(existing.map((f) => f.pattern));
        const newForbidden = incoming.conventions.forbidden.filter(
          (f) => !existingPatterns.has(f.pattern),
        );
        result.conventions.forbidden = [...existing, ...newForbidden];
      }
    }
  }

  // Merge architecture
  if (incoming.architecture) {
    if (!result.architecture) {
      result.architecture = { ...incoming.architecture };
    } else {
      if (!result.architecture.overview && incoming.architecture.overview) {
        result.architecture.overview = incoming.architecture.overview;
      }
      if (incoming.architecture.decisions) {
        const existing = result.architecture.decisions || [];
        const existingIds = new Set(existing.map((d) => d.id));
        const newDecisions = incoming.architecture.decisions.filter(
          (d) => !existingIds.has(d.id),
        );
        result.architecture.decisions = [...existing, ...newDecisions];
      }
      if (incoming.architecture.boundaries) {
        const existing = result.architecture.boundaries || [];
        const existingNames = new Set(existing.map((b) => b.name));
        const newBoundaries = incoming.architecture.boundaries.filter(
          (b) => !existingNames.has(b.name),
        );
        result.architecture.boundaries = [...existing, ...newBoundaries];
      }
    }
  }

  // Merge learnings
  if (incoming.learnings) {
    if (!result.learnings) {
      result.learnings = { ...incoming.learnings };
    } else {
      if (incoming.learnings.learnings) {
        const existing = result.learnings.learnings || [];
        const existingIds = new Set(existing.map((l) => l.id));
        const newLearnings = incoming.learnings.learnings.filter(
          (l) => !existingIds.has(l.id),
        );
        // Re-number incoming IDs to avoid conflicts
        let nextId = existing.length + 1;
        for (const l of newLearnings) {
          if (existingIds.has(l.id)) {
            l.id = `migrated-${nextId++}`;
          }
        }
        result.learnings.learnings = [...existing, ...newLearnings];
      }
    }
  }

  // Merge workflows
  if (incoming.workflows) {
    if (!result.workflows) {
      result.workflows = { ...incoming.workflows };
    } else {
      if (incoming.workflows.workflows) {
        const existing = result.workflows.workflows || [];
        const existingNames = new Set(existing.map((w) => w.name));
        const newWorkflows = incoming.workflows.workflows.filter(
          (w) => !existingNames.has(w.name),
        );
        result.workflows.workflows = [...existing, ...newWorkflows];
      }
      if (incoming.workflows.commands) {
        result.workflows.commands = {
          ...incoming.workflows.commands,
          ...result.workflows.commands,
        };
      }
    }
  }

  // Merge glossary
  if (incoming.glossary) {
    if (!result.glossary) {
      result.glossary = { ...incoming.glossary };
    } else {
      if (incoming.glossary.terms) {
        const existing = result.glossary.terms || [];
        const existingTerms = new Set(
          existing.map((t) => t.term.toLowerCase()),
        );
        const newTerms = incoming.glossary.terms.filter(
          (t) => !existingTerms.has(t.term.toLowerCase()),
        );
        result.glossary.terms = [...existing, ...newTerms];
      }
    }
  }

  return result;
}

/**
 * Count the number of extracted rules/items in a conventions section.
 */
function countConventionRules(
  conventions: ContextData['conventions'] | undefined,
): number {
  if (!conventions) return 0;
  let count = 0;
  if (conventions.code_style) count += conventions.code_style.length;
  if (conventions.naming) count += Object.keys(conventions.naming).length;
  if (conventions.forbidden) count += conventions.forbidden.length;
  if (conventions.patterns) count += Object.keys(conventions.patterns).length;
  return count;
}

export async function migrateCommand(): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  console.log('');
  logger.info('Scanning for existing AI context files...\n');

  // Detect existing rule files
  const foundFiles = await detectExistingRuleFiles(cwd);
  const allParsers = getParsers();

  // Build a set of found file patterns for display
  const foundPatterns = new Set(foundFiles.map((f) => f.path));

  // Display detection results
  console.log('  Found existing AI context files:');
  for (const parser of allParsers) {
    for (const pattern of parser.filePatterns) {
      const found = foundFiles.find((f) => f.path === pattern);
      if (found) {
        const lineCount = found.content.split('\n').length;
        console.log(
          `    ${chalk.green('\u2713')} ${pattern} (${lineCount} lines)`,
        );
      } else {
        console.log(
          `    ${chalk.red('\u2717')} ${pattern} ${chalk.dim('(not found)')}`,
        );
      }
    }
  }
  console.log('');

  // If nothing found, exit early
  if (foundFiles.length === 0) {
    logger.warn(
      'No existing AI context files found. Nothing to migrate.',
    );
    logger.info(
      'Run `dotcontext init` to create .context/ from scratch.',
    );
    return;
  }

  // Parse all found files
  const parseResults: Partial<ContextData>[] = [];

  for (const file of foundFiles) {
    process.stdout.write(`  Parsing ${file.path}... `);
    try {
      const parsed = file.parser.parse(file.content);
      parseResults.push(parsed);
      console.log(chalk.green('done'));
    } catch (err) {
      console.log(chalk.red('failed'));
      logger.error(
        `Failed to parse ${file.path}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (parseResults.length === 0) {
    logger.error('All parsers failed. Nothing to write.');
    return;
  }

  // Merge all parsed results
  process.stdout.write('  Merging into .context/ format... ');
  let merged: Partial<ContextData> = {};
  for (const parsed of parseResults) {
    merged = mergeContextData(merged, parsed);
  }
  console.log(chalk.green('done'));
  console.log('');

  // Ensure .context/ directory exists
  await ensureDir(contextDir);

  // Track which files were created and their sources
  const created: Array<{ file: string; detail: string }> = [];

  // Determine source attribution
  const sourceCount = foundFiles.length;
  const sourceLabel =
    sourceCount > 1
      ? `from ${sourceCount} sources`
      : `from ${foundFiles[0].path}`;

  // Write project.yaml (always)
  if (merged.project) {
    const projectPath = join(contextDir, 'project.yaml');
    await writeYamlFile(projectPath, merged.project);
    created.push({ file: '.context/project.yaml', detail: `(${sourceLabel})` });
  }

  // Write conventions.yaml (if data found)
  if (merged.conventions) {
    const conventionsPath = join(contextDir, 'conventions.yaml');
    await writeYamlFile(conventionsPath, merged.conventions);
    const ruleCount = countConventionRules(merged.conventions);
    created.push({
      file: '.context/conventions.yaml',
      detail: `(${ruleCount} rules extracted)`,
    });
  }

  // Write architecture.yaml (if data found)
  if (merged.architecture) {
    const architecturePath = join(contextDir, 'architecture.yaml');
    await writeYamlFile(architecturePath, merged.architecture);
    created.push({ file: '.context/architecture.yaml', detail: `(${sourceLabel})` });
  }

  // Write learnings.yaml (if data found)
  if (merged.learnings) {
    const learningsPath = join(contextDir, 'learnings.yaml');
    await writeYamlFile(learningsPath, merged.learnings);
    const count = merged.learnings.learnings?.length || 0;
    created.push({
      file: '.context/learnings.yaml',
      detail: `(${count} learnings extracted)`,
    });
  }

  // Write workflows.yaml (if data found)
  if (merged.workflows) {
    const workflowsPath = join(contextDir, 'workflows.yaml');
    await writeYamlFile(workflowsPath, merged.workflows);
    const cmdCount = merged.workflows.commands
      ? Object.keys(merged.workflows.commands).length
      : 0;
    const wfCount = merged.workflows.workflows?.length || 0;
    const parts: string[] = [];
    if (wfCount > 0) parts.push(`${wfCount} workflows`);
    if (cmdCount > 0) parts.push(`${cmdCount} commands`);
    created.push({
      file: '.context/workflows.yaml',
      detail: `(${parts.join(', ')})`,
    });
  }

  // Write glossary.yaml (if data found)
  if (merged.glossary) {
    const glossaryPath = join(contextDir, 'glossary.yaml');
    await writeYamlFile(glossaryPath, merged.glossary);
    const count = merged.glossary.terms?.length || 0;
    created.push({
      file: '.context/glossary.yaml',
      detail: `(${count} terms extracted)`,
    });
  }

  // Print summary
  console.log('  Created:');
  for (const item of created) {
    const padding = 30 - item.file.length;
    const spaces = padding > 0 ? ' '.repeat(padding) : ' ';
    console.log(
      `    ${chalk.green(item.file)}${spaces}${chalk.dim(item.detail)}`,
    );
  }

  console.log('');
  logger.success('Migration complete!');
  logger.info(
    'The migrated files are a starting point. Review and refine them.',
  );
  logger.info(
    `Run ${chalk.cyan('dotcontext validate')} to check the output.`,
  );
}
