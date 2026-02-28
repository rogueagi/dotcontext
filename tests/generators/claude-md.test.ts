import { describe, it, expect } from 'vitest';
import { ClaudeMdGenerator } from '../../src/generators/claude-md.js';
import { createTestContext, createFullTestContext } from '../helpers.js';

describe('ClaudeMdGenerator', () => {
  const generator = new ClaudeMdGenerator();

  it('has correct metadata', () => {
    expect(generator.name).toBe('claude-md');
    expect(generator.description).toContain('CLAUDE.md');
    expect(generator.outputPaths).toContain('CLAUDE.md');
  });

  it('generates output with correct path', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    expect(outputs).toHaveLength(1);
    expect(outputs[0].path).toBe('CLAUDE.md');
    expect(outputs[0].overwrite).toBe(true);
  });

  it('contains project name as h1', () => {
    const context = createTestContext({ project: { name: 'MyAwesomeProject' } });
    const outputs = generator.generate(context);
    expect(outputs[0].content).toContain('# MyAwesomeProject');
  });

  it('contains project description', () => {
    const context = createTestContext({
      project: { name: 'TestApp', description: 'A great test application' },
    });
    const outputs = generator.generate(context);
    expect(outputs[0].content).toContain('A great test application');
  });

  it('contains tech stack section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Tech Stack');
    expect(content).toContain('**Language:** TypeScript');
    expect(content).toContain('**Framework:** Next.js 15');
    expect(content).toContain('**Database:** PostgreSQL via Prisma');
    expect(content).toContain('**Package Manager:** npm');
  });

  it('contains project structure section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Project Structure');
    expect(content).toContain('`source`');
    expect(content).toContain('src/');
  });

  it('contains key files section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Key Files');
    expect(content).toContain('`prisma/schema.prisma`');
    expect(content).toContain('Database schema');
  });

  it('contains conventions in ALWAYS/NEVER format', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Conventions');
    expect(content).toContain('ALWAYS: Use early returns to avoid deep nesting');
    expect(content).toContain('ALWAYS: Prefer named exports over default exports');
    expect(content).toContain('NEVER use console.log');
    expect(content).toContain('use logger from src/lib/logger.ts instead');
  });

  it('contains naming conventions', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('### Naming Conventions');
    expect(content).toContain('**files:** kebab-case');
    expect(content).toContain('**components:** PascalCase');
  });

  it('contains architecture decisions', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Architecture');
    expect(content).toContain('A multi-tenant SaaS platform with row-level security.');
    expect(content).toContain('ADR-001: Use App Router');
    expect(content).toContain('**Status:** accepted');
    expect(content).toContain('**Decision:** All new routes use App Router.');
    expect(content).toContain('**Consequences:** No getServerSideProps available.');
  });

  it('contains boundaries', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('### Boundaries');
    expect(content).toContain('**Auth boundary:**');
  });

  it('contains learnings as warnings in blockquote format', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Learnings & Warnings');
    expect(content).toContain('> **WARNING (L-001): Prisma migrate dev breaks in CI**');
    expect(content).toContain('> Always use prisma migrate deploy in CI.');
  });

  it('contains commands', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Common Commands');
    expect(content).toContain('`npm run dev`');
    expect(content).toContain('`npm test`');
  });

  it('contains workflows with numbered steps', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Workflows');
    expect(content).toContain('### Add API route');
    expect(content).toContain('1. Create route handler');
    expect(content).toContain('2. Define Zod schema');
    expect(content).toContain('3. Write tests');
  });

  it('contains glossary with aliases', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Glossary');
    expect(content).toContain('**Organization**: A tenant in our multi-tenant system');
    expect(content).toContain('(also: org, tenant)');
    expect(content).toContain('**Member**: A user belonging to an organization');
  });

  it('handles minimal context with just project name', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const content = outputs[0].content;
    expect(content).toContain('# TestApp');
    // Should not contain optional sections
    expect(content).not.toContain('## Tech Stack');
    expect(content).not.toContain('## Conventions');
    expect(content).not.toContain('## Architecture');
    expect(content).not.toContain('## Learnings');
    expect(content).not.toContain('## Common Commands');
    expect(content).not.toContain('## Glossary');
  });

  it('includes dotcontext footer', () => {
    const context = createTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('Generated by [dotcontext]');
    expect(content).toContain('https://github.com/rogueagi/dotcontext');
  });

  it('does not have excessive blank lines', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    // Should never have 3+ consecutive newlines
    expect(content).not.toMatch(/\n{3,}/);
  });

  it('ends with a newline', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content.endsWith('\n')).toBe(true);
  });
});
