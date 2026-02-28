import { BaseGenerator, type GeneratorOutput } from '../generators/base.js';
import type { ContextData } from '../schema/context.schema.js';
import { stringify } from 'yaml';

/**
 * Capitalize the first letter of a string.
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert the stack object into a human-readable summary string.
 */
function buildStackSummary(stack: Record<string, unknown>): string {
  const labelMap: Record<string, string> = {
    language: 'Language',
    runtime: 'Runtime',
    framework: 'Framework',
    database: 'Database',
    styling: 'Styling',
    testing: 'Testing',
    deployment: 'Deployment',
    package_manager: 'Package Manager',
  };

  return Object.entries(stack)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([key, value]) => {
      const label = labelMap[key] ?? capitalize(key.replace(/_/g, ' '));
      return `${label}: ${String(value)}`;
    })
    .join('\n  ');
}

/**
 * Build the conventions block string for the Aider YAML config.
 * This constructs a multi-line string that captures all relevant context.
 */
function buildConventionsBlock(context: ContextData): string {
  const lines: string[] = [];

  // Project header
  lines.push(`Project: ${context.project.name}`);
  if (context.project.description) {
    lines.push(`Description: ${context.project.description}`);
  }

  // Stack summary
  if (context.project.stack) {
    const stackSummary = buildStackSummary(context.project.stack);
    if (stackSummary) {
      lines.push('');
      lines.push('Stack:');
      for (const line of stackSummary.split('\n')) {
        lines.push(`  ${line.trim()}`);
      }
    }
  }

  // Project structure
  if (context.project.structure) {
    const entries = Object.entries(context.project.structure);
    if (entries.length > 0) {
      lines.push('');
      lines.push('Project Structure:');
      for (const [dir, desc] of entries) {
        lines.push(`  ${dir}: ${desc}`);
      }
    }
  }

  // Code style
  if (context.conventions?.code_style && context.conventions.code_style.length > 0) {
    lines.push('');
    lines.push('Code Style:');
    for (const rule of context.conventions.code_style) {
      lines.push(`  - ${rule.rule}`);
    }
  }

  // Naming conventions
  if (context.conventions?.naming) {
    const entries = Object.entries(context.conventions.naming);
    if (entries.length > 0) {
      lines.push('');
      lines.push('Naming:');
      for (const [scope, convention] of entries) {
        lines.push(`  - ${scope}: ${convention}`);
      }
    }
  }

  // Patterns
  if (context.conventions?.patterns) {
    const entries = Object.entries(context.conventions.patterns);
    if (entries.length > 0) {
      lines.push('');
      lines.push('Patterns:');
      for (const [name, description] of entries) {
        lines.push(`  - ${name}: ${description}`);
      }
    }
  }

  // Forbidden patterns
  if (context.conventions?.forbidden && context.conventions.forbidden.length > 0) {
    lines.push('');
    lines.push('Forbidden:');
    for (const f of context.conventions.forbidden) {
      lines.push(`  - Do NOT use ${f.pattern} -- use ${f.use_instead} instead`);
    }
  }

  // Architecture
  if (context.architecture?.overview) {
    lines.push('');
    lines.push('Architecture:');
    lines.push(`  ${context.architecture.overview}`);
  }

  if (context.architecture?.boundaries && context.architecture.boundaries.length > 0) {
    lines.push('');
    lines.push('Boundaries:');
    for (const b of context.architecture.boundaries) {
      lines.push(`  - ${b.name}: ${b.description}`);
    }
  }

  // Key files
  if (context.project.key_files && context.project.key_files.length > 0) {
    lines.push('');
    lines.push('Key Files:');
    for (const kf of context.project.key_files) {
      lines.push(`  - ${kf.path}: ${kf.purpose}`);
    }
  }

  // Learnings
  if (context.learnings?.learnings && context.learnings.learnings.length > 0) {
    lines.push('');
    lines.push('Warnings:');
    for (const l of context.learnings.learnings) {
      lines.push(`  - [${l.id}] ${l.title}: ${l.description}`);
    }
  }

  // Commands
  if (context.workflows?.commands) {
    const entries = Object.entries(context.workflows.commands);
    if (entries.length > 0) {
      lines.push('');
      lines.push('Commands:');
      for (const [desc, cmd] of entries) {
        lines.push(`  - ${cmd}: ${desc}`);
      }
    }
  }

  // Glossary
  if (context.glossary?.terms && context.glossary.terms.length > 0) {
    lines.push('');
    lines.push('Glossary:');
    for (const t of context.glossary.terms) {
      const aliasStr = t.aliases && t.aliases.length > 0 ? ` (aliases: ${t.aliases.join(', ')})` : '';
      lines.push(`  - ${t.term}: ${t.definition}${aliasStr}`);
    }
  }

  // Override content
  const aiderOverrides = context.overrides?.aider;
  if (aiderOverrides && typeof aiderOverrides === 'string') {
    lines.push('');
    lines.push(aiderOverrides);
  } else if (aiderOverrides && typeof aiderOverrides === 'object') {
    const overrideObj = aiderOverrides as Record<string, unknown>;
    if (typeof overrideObj.append === 'string') {
      lines.push('');
      lines.push(overrideObj.append);
    }
  }

  // Footer
  lines.push('');
  lines.push('Generated by dotcontext -- https://github.com/rogueagi/dotcontext');

  return lines.join('\n');
}

/**
 * Clean up excessive blank lines.
 */
function cleanOutput(content: string): string {
  return content.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export class AiderGenerator extends BaseGenerator {
  name = 'aider';
  description = 'Generates .aider.conf.yml for Aider';
  outputPaths = ['.aider.conf.yml'];

  generate(context: ContextData): GeneratorOutput[] {
    const conventionsBlock = buildConventionsBlock(context);

    const yamlObj: Record<string, unknown> = {
      conventions: conventionsBlock,
    };

    const yamlContent = `# Generated by dotcontext\n${stringify(yamlObj, { lineWidth: 0 })}`;
    const content = cleanOutput(yamlContent);

    return [
      {
        path: '.aider.conf.yml',
        content,
        overwrite: true,
      },
    ];
  }
}
