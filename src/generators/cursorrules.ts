import type { ContextData } from '../schema/context.schema.js';
import { BaseGenerator, type GeneratorOutput } from './base.js';
import { renderTemplate } from '../utils/template.js';

// ─── Helper: convert Record<string, string> to {key, value}[] ───────────────
function recordToEntries(
  record: Record<string, unknown> | undefined,
): { key: string; value: string }[] {
  if (!record) return [];
  return Object.entries(record).map(([key, value]) => ({
    key,
    value: String(value),
  }));
}

// ─── Helper: convert stack to labeled entries ───────────────────────────────
function stackToEntries(
  stack: ContextData['project']['stack'] | undefined,
): { label: string; value: string }[] {
  if (!stack) return [];
  return Object.entries(stack)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([key, value]) => ({
      label: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
      value: String(value),
    }));
}

// ─── Helper: convert workflow steps to numbered steps ───────────────────────
function numberSteps(steps: string[]): { num: number; text: string }[] {
  return steps.map((text, i) => ({ num: i + 1, text }));
}

// ─── Helper: clean up rendered output ───────────────────────────────────────
function cleanOutput(content: string): string {
  return content.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ─── Helper: build the shared template data context ─────────────────────────
function buildTemplateData(context: ContextData): Record<string, unknown> {
  const data: Record<string, unknown> = {
    project: context.project,
    conventions: context.conventions,
    architecture: context.architecture,
    learnings: context.learnings,
    workflows: context.workflows,
    glossary: context.glossary,
    overrides: context.overrides,
  };

  // Pre-process objects to arrays for Handlebars iteration
  data.stackEntries = stackToEntries(context.project.stack);
  data.structureEntries = recordToEntries(context.project.structure);
  data.namingEntries = recordToEntries(context.conventions?.naming);
  data.patternEntries = recordToEntries(context.conventions?.patterns);
  data.commandEntries = recordToEntries(context.workflows?.commands);

  // Pre-process workflow steps to numbered format
  if (context.workflows?.workflows) {
    data['workflows'] = {
      ...context.workflows,
      workflows: context.workflows.workflows.map((wf) => ({
        ...wf,
        numberedSteps: numberSteps(wf.steps),
      })),
    };
  }

  return data;
}

// ─── Helper: check if a section has meaningful content ──────────────────────
function hasConventions(context: ContextData): boolean {
  const c = context.conventions;
  if (!c) return false;
  return !!(
    (c.code_style && c.code_style.length > 0) ||
    (c.naming && Object.keys(c.naming).length > 0) ||
    (c.patterns && Object.keys(c.patterns).length > 0) ||
    (c.forbidden && c.forbidden.length > 0)
  );
}

function hasArchitecture(context: ContextData): boolean {
  const a = context.architecture;
  const l = context.learnings;
  if (!a && !l) return false;
  return !!(
    a?.overview ||
    (a?.decisions && a.decisions.length > 0) ||
    (a?.boundaries && a.boundaries.length > 0) ||
    (l?.learnings && l.learnings.length > 0)
  );
}

function hasWorkflows(context: ContextData): boolean {
  const w = context.workflows;
  const g = context.glossary;
  if (!w && !g) return false;
  return !!(
    (w?.commands && Object.keys(w.commands).length > 0) ||
    (w?.workflows && w.workflows.length > 0) ||
    (g?.terms && g.terms.length > 0)
  );
}

// ─── Templates ──────────────────────────────────────────────────────────────

const CURSORRULES_TEMPLATE = `# Project: {{project.name}}

{{#if project.description}}
{{project.description}}
{{/if}}

{{#if project.stack}}
## Tech Stack
{{#each stackEntries}}
- {{this.label}}: {{this.value}}
{{/each}}
{{/if}}

{{#if conventions.code_style}}
## Rules
{{#each conventions.code_style}}
- {{this.rule}}
{{/each}}
{{/if}}

{{#if conventions.naming}}
## Naming
{{#each namingEntries}}
- {{this.key}}: {{this.value}}
{{/each}}
{{/if}}

{{#if conventions.forbidden}}
## Forbidden
{{#each conventions.forbidden}}
- Never use {{this.pattern}} → use {{this.use_instead}}
{{/each}}
{{/if}}

{{#if architecture.overview}}
## Architecture
{{architecture.overview}}
{{/if}}

{{#if architecture.boundaries}}
## Boundaries
{{#each architecture.boundaries}}
- {{this.name}}: {{this.description}}
{{/each}}
{{/if}}

{{#if learnings.learnings}}
## Warnings
{{#each learnings.learnings}}
- ⚠️ {{this.title}}: {{this.description}}
{{/each}}
{{/if}}

{{#if glossary.terms}}
## Glossary
{{#each glossary.terms}}
- {{this.term}}: {{this.definition}}
{{/each}}
{{/if}}`;

const PROJECT_MDC_TEMPLATE = `---
description: Project overview and tech stack for {{project.name}}
globs:
alwaysApply: true
---

# {{project.name}}

{{#if project.description}}
{{project.description}}
{{/if}}

{{#if project.stack}}
## Tech Stack
{{#each stackEntries}}
- **{{this.label}}:** {{this.value}}
{{/each}}
{{/if}}

{{#if project.structure}}
## Project Structure
{{#each structureEntries}}
- \`{{this.key}}\` — {{this.value}}
{{/each}}
{{/if}}

{{#if project.key_files}}
## Key Files
{{#each project.key_files}}
- \`{{this.path}}\` — {{this.purpose}}
{{/each}}
{{/if}}`;

const CONVENTIONS_MDC_TEMPLATE = `---
description: Code conventions and style rules
globs:
alwaysApply: true
---

{{#if conventions.code_style}}
## Code Style
{{#each conventions.code_style}}
- {{this.rule}}
{{/each}}
{{/if}}

{{#if conventions.naming}}
## Naming
{{#each namingEntries}}
- **{{this.key}}:** {{this.value}}
{{/each}}
{{/if}}

{{#if conventions.patterns}}
## Patterns
{{#each patternEntries}}
### {{this.key}}
{{this.value}}
{{/each}}
{{/if}}

{{#if conventions.forbidden}}
## Forbidden
{{#each conventions.forbidden}}
- Never use \`{{this.pattern}}\` — use \`{{this.use_instead}}\` instead
{{/each}}
{{/if}}`;

const ARCHITECTURE_MDC_TEMPLATE = `---
description: Architecture decisions and boundaries
globs:
alwaysApply: true
---

{{#if architecture.overview}}
{{architecture.overview}}
{{/if}}

{{#if architecture.decisions}}
## Decisions
{{#each architecture.decisions}}
### {{this.id}}: {{this.title}}
**Status:** {{this.status}}
{{this.decision}}
{{#if this.consequences}}
*Consequences:* {{this.consequences}}
{{/if}}
{{/each}}
{{/if}}

{{#if architecture.boundaries}}
## Boundaries
{{#each architecture.boundaries}}
- **{{this.name}}:** {{this.description}}
{{/each}}
{{/if}}

{{#if learnings.learnings}}
## Warnings
{{#each learnings.learnings}}
- ⚠️ **{{this.title}}:** {{this.description}}
{{/each}}
{{/if}}`;

const WORKFLOWS_MDC_TEMPLATE = `---
description: Development workflows and commands
globs:
alwaysApply: true
---

{{#if workflows.commands}}
## Commands
{{#each commandEntries}}
- \`{{this.value}}\` — {{this.key}}
{{/each}}
{{/if}}

{{#if workflows.workflows}}
## Workflows
{{#each workflows.workflows}}
### {{this.name}}
{{#each numberedSteps}}
{{this.num}}. {{this.text}}
{{/each}}
{{/each}}
{{/if}}

{{#if glossary.terms}}
## Glossary
{{#each glossary.terms}}
- **{{this.term}}:** {{this.definition}}
{{/each}}
{{/if}}`;

// ─── Generator ──────────────────────────────────────────────────────────────

export class CursorGenerator extends BaseGenerator {
  name = 'cursor';
  description = 'Generates .cursorrules and .cursor/rules/*.mdc for Cursor';
  outputPaths = ['.cursorrules', '.cursor/rules/'];

  generate(context: ContextData): GeneratorOutput[] {
    const outputs: GeneratorOutput[] = [];
    const data = buildTemplateData(context);

    // Apply cursor-specific overrides if present
    const cursorOverrides = context.overrides?.cursor;
    if (cursorOverrides && typeof cursorOverrides === 'object') {
      Object.assign(data, cursorOverrides);
    }

    // 1. Legacy .cursorrules file (always generated)
    outputs.push({
      path: '.cursorrules',
      content: cleanOutput(renderTemplate(CURSORRULES_TEMPLATE, data)),
      overwrite: true,
    });

    // 2. .cursor/rules/project.mdc (always generated — project section is required)
    outputs.push({
      path: '.cursor/rules/project.mdc',
      content: cleanOutput(renderTemplate(PROJECT_MDC_TEMPLATE, data)),
      overwrite: true,
    });

    // 3. .cursor/rules/conventions.mdc (only if conventions have content)
    if (hasConventions(context)) {
      outputs.push({
        path: '.cursor/rules/conventions.mdc',
        content: cleanOutput(renderTemplate(CONVENTIONS_MDC_TEMPLATE, data)),
        overwrite: true,
      });
    }

    // 4. .cursor/rules/architecture.mdc (only if architecture or learnings have content)
    if (hasArchitecture(context)) {
      outputs.push({
        path: '.cursor/rules/architecture.mdc',
        content: cleanOutput(renderTemplate(ARCHITECTURE_MDC_TEMPLATE, data)),
        overwrite: true,
      });
    }

    // 5. .cursor/rules/workflows.mdc (only if workflows, commands, or glossary have content)
    if (hasWorkflows(context)) {
      outputs.push({
        path: '.cursor/rules/workflows.mdc',
        content: cleanOutput(renderTemplate(WORKFLOWS_MDC_TEMPLATE, data)),
        overwrite: true,
      });
    }

    return outputs;
  }
}
