import { join } from 'node:path';
import { logger } from '../utils/logger.js';
import { readYamlFile, writeFile, fileExists } from '../utils/file-io.js';
import { getEnabledGenerators } from '../generators/index.js';
import type { ContextData } from '../schema/context.schema.js';
import type { GeneratorOutput } from '../generators/base.js';

interface CompileOptions {
  tools?: string;
  outputDir?: string;
}

export async function loadContext(contextDir: string): Promise<ContextData> {
  // Load each YAML file if it exists, assembling the full context
  const loadYaml = async (name: string) => {
    const path = join(contextDir, name);
    if (await fileExists(path)) {
      return await readYamlFile(path);
    }
    return undefined;
  };

  const project = await loadYaml('project.yaml');
  if (!project || typeof project !== 'object' || !('name' in (project as Record<string, unknown>))) {
    throw new Error('project.yaml is missing or invalid — it must contain at least a "name" field.');
  }

  const conventions = await loadYaml('conventions.yaml');
  const architecture = await loadYaml('architecture.yaml');
  const learnings = await loadYaml('learnings.yaml');
  const workflows = await loadYaml('workflows.yaml');
  const glossary = await loadYaml('glossary.yaml');

  // Load overrides directory if it exists
  let overrides: Record<string, unknown> | undefined;
  const overridesDir = join(contextDir, 'overrides');
  if (await fileExists(overridesDir)) {
    // Read each YAML in overrides/ and key by filename (sans extension)
    const { readdir } = await import('node:fs/promises');
    const files = await readdir(overridesDir);
    overrides = {};
    for (const file of files) {
      if (file.endsWith('.yaml') || file.endsWith('.yml')) {
        const key = file.replace(/\.ya?ml$/, '');
        overrides[key] = await readYamlFile(join(overridesDir, file));
      }
    }
  }

  return {
    project: project as ContextData['project'],
    conventions: conventions as ContextData['conventions'],
    architecture: architecture as ContextData['architecture'],
    learnings: learnings as ContextData['learnings'],
    workflows: workflows as ContextData['workflows'],
    glossary: glossary as ContextData['glossary'],
    overrides,
  };
}

export async function compileCommand(options: CompileOptions): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');
  const outputDir = options.outputDir || cwd;

  if (!(await fileExists(contextDir))) {
    logger.error('.context/ directory not found.');
    logger.info('Run `dotcontext init` to create it.');
    process.exitCode = 1;
    return;
  }

  const tools = options.tools?.split(',').map(t => t.trim()).filter(Boolean);

  logger.info('Loading context from .context/...');
  let context: ContextData;
  try {
    context = await loadContext(contextDir);
  } catch (err) {
    logger.error(`Failed to load context: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
  }

  const generators = getEnabledGenerators(tools);
  if (generators.length === 0) {
    logger.warn('No generators matched the specified tools.');
    logger.info(`Available tools: ${getEnabledGenerators().map(g => g.name).join(', ')}`);
    return;
  }

  logger.info(`Running ${generators.length} generator(s)...`);

  // Run all generators in parallel
  const results = await Promise.all(
    generators.map(async (gen) => {
      try {
        return { name: gen.name, outputs: gen.generate(context), error: null };
      } catch (err) {
        return { name: gen.name, outputs: [] as GeneratorOutput[], error: err };
      }
    })
  );

  // Write all outputs sequentially
  let totalFiles = 0;
  for (const result of results) {
    if (result.error) {
      logger.error(`Generator "${result.name}" failed: ${result.error instanceof Error ? result.error.message : String(result.error)}`);
      continue;
    }
    for (const output of result.outputs) {
      const outPath = join(outputDir, output.path);
      try {
        await writeFile(outPath, output.content);
        logger.success(`${output.path}`);
        totalFiles++;
      } catch (err) {
        logger.error(`Failed to write ${output.path}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  console.log('');
  logger.success(`Generated ${totalFiles} file(s) from ${generators.length} generator(s).`);
}
