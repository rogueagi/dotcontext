import { BaseGenerator } from './base.js';
import { ClaudeMdGenerator } from './claude-md.js';
import { CodexGenerator } from './codex.js';
import { CursorGenerator } from './cursorrules.js';
import { CopilotGenerator } from './copilot.js';
import { WindsurfGenerator } from './windsurf.js';
import { AiderGenerator } from './aider.js';
import { GenericMdGenerator } from './generic-md.js';

export function getGenerators(): BaseGenerator[] {
  return [
    new ClaudeMdGenerator(),
    new CodexGenerator(),
    new CursorGenerator(),
    new CopilotGenerator(),
    new WindsurfGenerator(),
    new AiderGenerator(),
    new GenericMdGenerator(),
  ];
}

/**
 * Alias map so users can use short names like "claude" instead of "claude-md".
 */
const TOOL_ALIASES: Record<string, string> = {
  claude: 'claude-md',
  'generic': 'generic-md',
};

export function getEnabledGenerators(tools?: string[]): BaseGenerator[] {
  const all = getGenerators();
  if (!tools || tools.length === 0) return all;
  const toolSet = new Set(
    tools.map((t) => {
      const key = t.toLowerCase().trim();
      return TOOL_ALIASES[key] ?? key;
    }),
  );
  return all.filter((g) => toolSet.has(g.name.toLowerCase()));
}
