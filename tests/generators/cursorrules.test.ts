import { describe, it, expect } from 'vitest';
import { CursorGenerator } from '../../src/generators/cursorrules.js';
import { createTestContext, createFullTestContext } from '../helpers.js';

describe('CursorGenerator', () => {
  const generator = new CursorGenerator();

  it('has correct metadata', () => {
    expect(generator.name).toBe('cursor');
    expect(generator.description).toContain('Cursor');
    expect(generator.outputPaths).toContain('.cursorrules');
  });

  it('generates .cursorrules file', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules).toBeDefined();
    expect(cursorrules!.overwrite).toBe(true);
  });

  it('generates .cursor/rules/project.mdc', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const projectMdc = outputs.find((o) => o.path === '.cursor/rules/project.mdc');
    expect(projectMdc).toBeDefined();
  });

  it('generates .cursor/rules/conventions.mdc when conventions exist', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const conventionsMdc = outputs.find((o) => o.path === '.cursor/rules/conventions.mdc');
    expect(conventionsMdc).toBeDefined();
    expect(conventionsMdc!.content).toContain('Code Style');
  });

  it('does NOT generate conventions.mdc when no conventions', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const conventionsMdc = outputs.find((o) => o.path === '.cursor/rules/conventions.mdc');
    expect(conventionsMdc).toBeUndefined();
  });

  it('generates architecture.mdc when architecture exists', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const archMdc = outputs.find((o) => o.path === '.cursor/rules/architecture.mdc');
    expect(archMdc).toBeDefined();
    expect(archMdc!.content).toContain('A multi-tenant SaaS platform');
  });

  it('does NOT generate architecture.mdc when no architecture or learnings', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const archMdc = outputs.find((o) => o.path === '.cursor/rules/architecture.mdc');
    expect(archMdc).toBeUndefined();
  });

  it('generates workflows.mdc when workflows or glossary exist', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const workflowsMdc = outputs.find((o) => o.path === '.cursor/rules/workflows.mdc');
    expect(workflowsMdc).toBeDefined();
    expect(workflowsMdc!.content).toContain('Commands');
  });

  it('does NOT generate workflows.mdc when no workflows or glossary', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const workflowsMdc = outputs.find((o) => o.path === '.cursor/rules/workflows.mdc');
    expect(workflowsMdc).toBeUndefined();
  });

  it('.mdc files have YAML frontmatter with alwaysApply', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const projectMdc = outputs.find((o) => o.path === '.cursor/rules/project.mdc');
    expect(projectMdc!.content).toMatch(/^---\n/);
    expect(projectMdc!.content).toContain('alwaysApply: true');
    expect(projectMdc!.content).toMatch(/---\n\n/);
  });

  it('.cursorrules contains project name', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('TestApp');
  });

  it('.cursorrules contains tech stack', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Tech Stack');
    expect(cursorrules!.content).toContain('TypeScript');
  });

  it('.cursorrules contains rules section', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Rules');
    expect(cursorrules!.content).toContain('Use early returns to avoid deep nesting');
  });

  it('.cursorrules contains forbidden patterns', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Forbidden');
    expect(cursorrules!.content).toContain('console.log');
  });

  it('.cursorrules contains naming section', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Naming');
    expect(cursorrules!.content).toContain('kebab-case');
  });

  it('.cursorrules contains architecture overview', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Architecture');
    expect(cursorrules!.content).toContain('A multi-tenant SaaS platform');
  });

  it('.cursorrules contains learnings as warnings', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('## Warnings');
    expect(cursorrules!.content).toContain('Prisma migrate dev breaks in CI');
  });

  it('handles minimal context (just project name)', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    // Should always have .cursorrules and project.mdc
    expect(outputs.length).toBeGreaterThanOrEqual(2);
    const cursorrules = outputs.find((o) => o.path === '.cursorrules');
    expect(cursorrules!.content).toContain('TestApp');
  });

  it('minimal context only generates .cursorrules and project.mdc', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const paths = outputs.map((o) => o.path);
    expect(paths).toContain('.cursorrules');
    expect(paths).toContain('.cursor/rules/project.mdc');
    expect(paths).not.toContain('.cursor/rules/conventions.mdc');
    expect(paths).not.toContain('.cursor/rules/architecture.mdc');
    expect(paths).not.toContain('.cursor/rules/workflows.mdc');
  });
});
