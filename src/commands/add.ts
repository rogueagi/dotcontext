import { join } from 'node:path';
import { input, editor, select } from '@inquirer/prompts';
import { logger } from '../utils/logger.js';
import { readYamlFile, writeYamlFile, fileExists } from '../utils/file-io.js';
import type { Learning, Decision } from '../schema/context.schema.js';

export async function addCommand(type: string): Promise<void> {
  const cwd = process.cwd();
  const contextDir = join(cwd, '.context');

  if (!(await fileExists(contextDir))) {
    logger.error('.context/ directory not found.');
    logger.info('Run `dotcontext init` to create it.');
    process.exitCode = 1;
    return;
  }

  switch (type.toLowerCase()) {
    case 'learning':
      await addLearning(contextDir);
      break;
    case 'decision':
      await addDecision(contextDir);
      break;
    default:
      logger.error(`Unknown type: "${type}". Supported types: learning, decision`);
      process.exitCode = 1;
  }
}

async function addLearning(contextDir: string): Promise<void> {
  const title = await input({
    message: 'Learning title:',
    validate: (v: string) => v.trim().length > 0 || 'Required',
  });

  const description = await editor({
    message: 'Describe what you learned:',
  });

  const tagsRaw = await input({
    message: 'Tags (comma-separated):',
    default: '',
  });

  const learningsPath = join(contextDir, 'learnings.yaml');
  let data: { learnings?: Learning[] } = {};

  if (await fileExists(learningsPath)) {
    const existing = await readYamlFile(learningsPath);
    if (existing && typeof existing === 'object') data = existing as typeof data;
  }

  if (!data.learnings) data.learnings = [];
  const id = `L-${String(data.learnings.length + 1).padStart(3, '0')}`;
  const tags = tagsRaw.split(',').map((t: string) => t.trim()).filter(Boolean);

  data.learnings.push({
    id,
    title: title.trim(),
    date: new Date().toISOString().split('T')[0],
    description: description.trim(),
    ...(tags.length > 0 ? { tags } : {}),
  });

  await writeYamlFile(learningsPath, data);
  logger.success(`Added learning ${id}: "${title.trim()}"`);
}

async function addDecision(contextDir: string): Promise<void> {
  const title = await input({
    message: 'Decision title:',
    validate: (v: string) => v.trim().length > 0 || 'Required',
  });

  const context = await input({
    message: 'Context (why this decision?):',
    default: '',
  });

  const decision = await input({
    message: 'Decision:',
    validate: (v: string) => v.trim().length > 0 || 'Required',
  });

  const consequences = await input({
    message: 'Consequences:',
    default: '',
  });

  const status = await select({
    message: 'Status:',
    choices: [
      { value: 'accepted', name: 'accepted' },
      { value: 'proposed', name: 'proposed' },
      { value: 'deprecated', name: 'deprecated' },
      { value: 'superseded', name: 'superseded' },
    ],
    default: 'accepted',
  });

  const archPath = join(contextDir, 'architecture.yaml');
  let data: { overview?: string; decisions?: Decision[]; boundaries?: unknown[] } = {};

  if (await fileExists(archPath)) {
    const existing = await readYamlFile(archPath);
    if (existing && typeof existing === 'object') data = existing as typeof data;
  }

  if (!data.decisions) data.decisions = [];
  const id = `ADR-${String(data.decisions.length + 1).padStart(3, '0')}`;

  data.decisions.push({
    id,
    title: title.trim(),
    date: new Date().toISOString().split('T')[0],
    status,
    context: context.trim() || undefined,
    decision: decision.trim(),
    consequences: consequences.trim() || undefined,
  });

  await writeYamlFile(archPath, data);
  logger.success(`Added decision ${id}: "${title.trim()}"`);
}
