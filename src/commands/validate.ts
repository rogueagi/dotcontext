import { join } from 'node:path';
import { readdir } from 'node:fs/promises';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';
import { readYamlFile, fileExists } from '../utils/file-io.js';
import {
  projectSchema,
  conventionsSchema,
  architectureSchema,
  learningsSchema,
  workflowsSchema,
  glossarySchema,
} from '../schema/context.schema.js';
import type { ZodSchema } from 'zod';

/**
 * Mapping of context file names to their Zod schemas.
 */
const FILE_SCHEMAS: Record<string, ZodSchema> = {
  'project.yaml': projectSchema,
  'conventions.yaml': conventionsSchema,
  'architecture.yaml': architectureSchema,
  'learnings.yaml': learningsSchema,
  'workflows.yaml': workflowsSchema,
  'glossary.yaml': glossarySchema,
};

interface ValidationError {
  file: string;
  path: string;
  message: string;
}

export async function validateCommand(): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  // Check if .context/ exists
  if (!(await fileExists(contextDir))) {
    logger.error('.context/ directory not found.');
    logger.info('Run `dotcontext init` to create it.');
    process.exitCode = 1;
    return;
  }

  // Read all files in .context/
  let files: string[];
  try {
    files = await readdir(contextDir);
  } catch (err) {
    logger.error(`Failed to read .context/ directory: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
  }

  const yamlFiles = files.filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));

  if (yamlFiles.length === 0) {
    logger.warn('No YAML files found in .context/');
    logger.info('Run `dotcontext init` to create default context files.');
    return;
  }

  logger.info(`Validating ${yamlFiles.length} file(s) in .context/...\n`);

  const errors: ValidationError[] = [];
  let validCount = 0;

  // Check that project.yaml exists (it's required)
  const hasProject = yamlFiles.includes('project.yaml');
  if (!hasProject) {
    errors.push({
      file: 'project.yaml',
      path: '',
      message: 'Required file project.yaml is missing from .context/',
    });
  }

  for (const file of yamlFiles) {
    const filePath = join(contextDir, file);
    const schema = FILE_SCHEMAS[file];

    // Parse YAML
    let data: unknown;
    try {
      data = await readYamlFile(filePath);
    } catch (err) {
      errors.push({
        file,
        path: '',
        message: `Failed to parse YAML: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    // Handle empty files
    if (data === null || data === undefined) {
      // Empty YAML files are okay for optional configs
      if (file === 'project.yaml') {
        errors.push({
          file,
          path: '',
          message: 'project.yaml must not be empty',
        });
      } else {
        logger.debug(`${file} is empty, skipping validation.`);
        validCount++;
      }
      continue;
    }

    // If we have a schema for this file, validate
    if (schema) {
      try {
        schema.parse(data);
        validCount++;
        logger.success(`${file} is valid`);
      } catch (err) {
        if (err instanceof ZodError) {
          for (const issue of err.issues) {
            errors.push({
              file,
              path: issue.path.join('.'),
              message: issue.message,
            });
          }
        } else {
          errors.push({
            file,
            path: '',
            message: `Unexpected validation error: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      }
    } else {
      // Unknown file -- not in our schema map, but still valid YAML
      logger.warn(`${file} has no known schema, skipping validation.`);
      validCount++;
    }
  }

  console.log('');

  if (errors.length === 0) {
    logger.success(`All ${validCount} file(s) are valid.`);
    process.exitCode = 0;
  } else {
    logger.error(`Found ${errors.length} validation error(s):\n`);

    for (const err of errors) {
      const pathStr = err.path ? ` at "${err.path}"` : '';
      logger.error(`  ${err.file}${pathStr}: ${err.message}`);
    }

    console.log('');
    logger.info(`${validCount} file(s) valid, ${errors.length} error(s) found.`);
    process.exitCode = 1;
  }
}
