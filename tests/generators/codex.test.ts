import { describe, it, expect } from 'vitest';
import { CodexGenerator } from '../../src/generators/codex.js';
import { createTestContext, createFullTestContext } from '../helpers.js';

describe('CodexGenerator', () => {
  const generator = new CodexGenerator();

  it('has correct metadata', () => {
    expect(generator.name).toBe('codex');
    expect(generator.description).toContain('AGENTS.md');
    expect(generator.outputPaths).toContain('AGENTS.md');
  });

  it('generates AGENTS.md', () => {
    const context = createFullTestContext();
    const outputs = generator.generate(context);
    expect(outputs).toHaveLength(1);
    expect(outputs[0].path).toBe('AGENTS.md');
    expect(outputs[0].overwrite).toBe(true);
  });

  it('contains project name', () => {
    const context = createTestContext({ project: { name: 'CodexTestApp' } });
    const content = generator.generate(context)[0].content;
    expect(content).toContain('# CodexTestApp');
  });

  it('contains Setup section with tech stack', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Setup');
    expect(content).toContain('TypeScript');
    expect(content).toContain('Next.js 15');
    expect(content).toContain('Vercel');
  });

  it('contains Commands section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Commands');
    expect(content).toContain('`npm run dev`');
    expect(content).toContain('`npm test`');
    expect(content).toContain('`npm run lint`');
  });

  it('contains Project Structure section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Project Structure');
    expect(content).toContain('`source`');
    expect(content).toContain('src/');
  });

  it('contains Conventions section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Conventions');
    expect(content).toContain('Use early returns to avoid deep nesting');
  });

  it('contains Do Not section for forbidden patterns', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Do Not');
    expect(content).toContain('Do not use console.log');
    expect(content).toContain('Do not use any type');
  });

  it('contains Workflows section with numbered steps', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Workflows');
    expect(content).toContain('### Add API route');
    expect(content).toContain('1. Create route handler');
    expect(content).toContain('2. Define Zod schema');
    expect(content).toContain('3. Write tests');
  });

  it('contains Architecture section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Architecture');
    expect(content).toContain('A multi-tenant SaaS platform');
  });

  it('contains Known Issues / learnings section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Known Issues');
    expect(content).toContain('Prisma migrate dev breaks in CI');
    expect(content).toContain('Always use prisma migrate deploy in CI.');
  });

  it('contains Glossary section', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).toContain('## Glossary');
    expect(content).toContain('**Organization**');
    expect(content).toContain('A tenant in our multi-tenant system');
  });

  it('handles minimal context', () => {
    const context = createTestContext();
    const outputs = generator.generate(context);
    const content = outputs[0].content;
    expect(content).toContain('# TestApp');
    expect(content).not.toContain('## Setup');
    expect(content).not.toContain('## Commands');
    expect(content).not.toContain('## Conventions');
    expect(content).not.toContain('## Do Not');
  });

  it('does not have excessive blank lines', () => {
    const context = createFullTestContext();
    const content = generator.generate(context)[0].content;
    expect(content).not.toMatch(/\n{3,}/);
  });
});
