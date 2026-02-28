import { BaseGenerator, type GeneratorOutput } from '../generators/base.js';
import { renderTemplate } from '../utils/template.js';
import type { ContextData } from '../schema/context.schema.js';

const TEMPLATE = `# {{project.name}}

{{#if project.description}}
{{project.description}}
{{/if}}

{{#if project.stack}}
## Setup
{{#each stackEntries}}
- {{this.label}}: {{this.value}}
{{/each}}
{{/if}}

{{#if workflows.commands}}
## Commands
{{#each commandEntries}}
- \`{{this.value}}\`: {{this.key}}
{{/each}}
{{/if}}

{{#if project.structure}}
## Project Structure
{{#each structureEntries}}
- \`{{this.key}}\`: {{this.value}}
{{/each}}
{{/if}}

{{#if project.key_files}}
## Key Files
{{#each project.key_files}}
- \`{{this.path}}\`: {{this.purpose}}
{{/each}}
{{/if}}

{{#if conventions.code_style}}
## Conventions
{{#each conventions.code_style}}
- {{this.rule}}
{{/each}}
{{/if}}

{{#if conventions.forbidden}}
## Do Not
{{#each conventions.forbidden}}
- Do not use {{this.pattern}} — use {{this.use_instead}}
{{/each}}
{{/if}}

{{#if workflows.workflows}}
## Workflows
{{#each processedWorkflows}}
### {{this.name}}
{{#each this.steps}}
{{this.num}}. {{this.text}}
{{/each}}
{{/each}}
{{/if}}

{{#if architecture.overview}}
## Architecture
{{architecture.overview}}
{{/if}}

{{#if learnings.learnings}}
## Known Issues
{{#each learnings.learnings}}
- {{this.title}}: {{this.description}}
{{/each}}
{{/if}}

{{#if glossary.terms}}
## Glossary
{{#each glossary.terms}}
- **{{this.term}}**: {{this.definition}}
{{/each}}
{{/if}}

{{#if overrideContent}}

{{overrideContent}}
{{/if}}
`;

/**
 * Capitalize the first letter of a string.
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert a Record<string, string> into an array of {key, value} objects.
 */
function recordToEntries(record: Record<string, string>): Array<{ key: string; value: string }> {
  return Object.entries(record).map(([key, value]) => ({ key, value }));
}

/**
 * Convert the stack object into a label/value array for template rendering.
 */
function stackToEntries(
  stack: Record<string, unknown>,
): Array<{ label: string; value: string }> {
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
    .map(([key, value]) => ({
      label: labelMap[key] ?? capitalize(key.replace(/_/g, ' ')),
      value: String(value),
    }));
}

/**
 * Pre-process workflow steps into numbered objects for 1-based indexing.
 */
function processWorkflows(
  workflows: Array<{ name: string; steps: string[] }>,
): Array<{ name: string; steps: Array<{ num: number; text: string }> }> {
  return workflows.map((wf) => ({
    name: wf.name,
    steps: wf.steps.map((text, idx) => ({ num: idx + 1, text })),
  }));
}

/**
 * Clean up excessive blank lines from Handlebars output.
 */
function cleanOutput(content: string): string {
  return content.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export class CodexGenerator extends BaseGenerator {
  name = 'codex';
  description = 'Generates AGENTS.md for OpenAI Codex CLI';
  outputPaths = ['AGENTS.md'];

  generate(context: ContextData): GeneratorOutput[] {
    // Build template data with pre-processed helper arrays
    const data: Record<string, unknown> = {
      project: context.project,
      conventions: context.conventions,
      architecture: context.architecture,
      learnings: context.learnings,
      workflows: context.workflows,
      glossary: context.glossary,
    };

    // Pre-process stack entries
    if (context.project.stack) {
      data.stackEntries = stackToEntries(context.project.stack);
    }

    // Pre-process structure entries
    if (context.project.structure) {
      data.structureEntries = recordToEntries(context.project.structure);
    }

    // Pre-process command entries
    if (context.workflows?.commands) {
      data.commandEntries = recordToEntries(context.workflows.commands);
    }

    // Pre-process workflows with 1-based step numbering
    if (context.workflows?.workflows) {
      data.processedWorkflows = processWorkflows(context.workflows.workflows);
    }

    // Apply Codex-specific overrides
    const codexOverrides = context.overrides?.codex;
    if (codexOverrides && typeof codexOverrides === 'string') {
      data.overrideContent = codexOverrides;
    } else if (codexOverrides && typeof codexOverrides === 'object') {
      const overrideObj = codexOverrides as Record<string, unknown>;
      if (typeof overrideObj.append === 'string') {
        data.overrideContent = overrideObj.append;
      }
    }

    const rendered = renderTemplate(TEMPLATE, data);
    const content = cleanOutput(rendered);

    return [
      {
        path: 'AGENTS.md',
        content,
        overwrite: true,
      },
    ];
  }
}
