import { readFile, access, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { constants } from 'node:fs';

export interface ExistingRuleFile {
  /** Relative path from project root */
  path: string;
  /** File size in bytes */
  size: number;
  /** Tool this file is associated with */
  tool: string;
}

export interface ExistingRulesScanResult {
  /** Existing AI context/rules files found */
  files: ExistingRuleFile[];
  /** Names of tools that have existing config */
  detectedTools: string[];
  suggestions: string[];
}

const RULES_FILES: Array<{ path: string; tool: string }> = [
  { path: '.cursorrules', tool: 'Cursor' },
  { path: '.cursor/rules', tool: 'Cursor' },
  { path: 'CLAUDE.md', tool: 'Claude Code' },
  { path: '.claude/settings.json', tool: 'Claude Code' },
  { path: '.github/copilot-instructions.md', tool: 'GitHub Copilot' },
  { path: 'AGENTS.md', tool: 'Codex / Agents' },
  { path: '.windsurfrules', tool: 'Windsurf' },
  { path: '.aider.conf.yml', tool: 'Aider' },
  { path: '.aider.model.yml', tool: 'Aider' },
  { path: 'AI-CONTEXT.md', tool: 'Generic AI Context' },
  { path: '.ai/context.md', tool: 'Generic AI Context' },
  { path: '.context/project.yaml', tool: 'dotcontext' },
  { path: '.context/conventions.yaml', tool: 'dotcontext' },
  { path: '.context/architecture.yaml', tool: 'dotcontext' },
  { path: '.coderabbit.yaml', tool: 'CodeRabbit' },
  { path: '.sourcery.yaml', tool: 'Sourcery' },
  { path: '.deepsource.toml', tool: 'DeepSource' },
  { path: 'codeium.json', tool: 'Codeium' },
  { path: '.continue/config.json', tool: 'Continue' },
  { path: '.continue/config.ts', tool: 'Continue' },
];

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function scanExistingRules(
  projectRoot: string,
): Promise<ExistingRulesScanResult> {
  const result: ExistingRulesScanResult = {
    files: [],
    detectedTools: [],
    suggestions: [],
  };

  const checks = RULES_FILES.map(async ({ path, tool }) => {
    const fullPath = join(projectRoot, path);
    if (await fileExists(fullPath)) {
      try {
        const stats = await stat(fullPath);
        return {
          path,
          size: stats.size,
          tool,
        };
      } catch {
        return null;
      }
    }
    return null;
  });

  const results = await Promise.all(checks);

  for (const entry of results) {
    if (entry) {
      result.files.push(entry);
    }
  }

  // Deduplicate detected tools
  const toolSet = new Set<string>();
  for (const file of result.files) {
    toolSet.add(file.tool);
  }
  result.detectedTools = Array.from(toolSet).sort();

  // Suggestions
  if (result.files.length > 0) {
    result.suggestions.push(
      `Found ${result.files.length} existing AI context file(s) for: ${result.detectedTools.join(', ')}. ` +
        'These can be parsed and merged into .context/ files.',
    );
  }

  if (
    result.detectedTools.length > 1 &&
    !result.detectedTools.includes('dotcontext')
  ) {
    result.suggestions.push(
      'Multiple AI tools detected — dotcontext can unify these into a single source of truth.',
    );
  }

  return result;
}
