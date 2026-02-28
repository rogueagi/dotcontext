import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ClaudeMdParser } from '../../src/parser/claude-md.parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, '..', 'fixtures');

describe('ClaudeMdParser', () => {
  const parser = new ClaudeMdParser();

  it('has correct metadata', () => {
    expect(parser.name).toBe('claude-md');
    expect(parser.filePatterns).toContain('CLAUDE.md');
  });

  describe('parsing fixture file', () => {
    let content: string;

    it('loads fixture file', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      expect(content).toBeDefined();
      expect(content.length).toBeGreaterThan(0);
    });

    it('extracts project name from h1', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.project?.name).toBe('MyProject');
    });

    it('extracts project description', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.project?.description).toBe('A web application for managing tasks.');
    });

    it('parses tech stack', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.project?.stack).toBeDefined();
      const stack = result.project!.stack as Record<string, string>;
      expect(stack['language']).toBe('TypeScript');
      expect(stack['framework']).toBe('Next.js 14');
      expect(stack['database']).toBe('PostgreSQL via Prisma');
    });

    it('extracts key files', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.project?.key_files).toBeDefined();
      const files = result.project!.key_files!;
      expect(files.length).toBeGreaterThanOrEqual(2);
      const paths = files.map((f) => f.path);
      expect(paths).toContain('prisma/schema.prisma');
      expect(paths).toContain('src/middleware.ts');
    });

    it('extracts conventions', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.conventions).toBeDefined();
      // Code style rules
      expect(result.conventions?.code_style).toBeDefined();
      const rules = result.conventions!.code_style!.map((r) => r.rule);
      expect(rules.some((r) => r.includes('early returns'))).toBe(true);
    });

    it('extracts naming conventions', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.conventions?.naming).toBeDefined();
      expect(result.conventions!.naming!['files']).toBe('kebab-case');
      expect(result.conventions!.naming!['components']).toBe('PascalCase');
    });

    it('extracts forbidden patterns', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.conventions?.forbidden).toBeDefined();
      const forbidden = result.conventions!.forbidden!;
      const patterns = forbidden.map((f) => f.pattern);
      expect(patterns.some((p) => p.includes('console.log'))).toBe(true);
      expect(patterns.some((p) => p.includes('any'))).toBe(true);
    });

    it('extracts commands', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.workflows?.commands).toBeDefined();
      const commands = result.workflows!.commands!;
      // Should have extracted dev and test commands
      expect(Object.keys(commands).length).toBeGreaterThanOrEqual(2);
    });

    it('extracts glossary terms', async () => {
      content = await readFile(
        join(fixturesDir, 'existing-claude-md', 'CLAUDE.md'),
        'utf-8',
      );
      const result = parser.parse(content);
      expect(result.glossary?.terms).toBeDefined();
      const terms = result.glossary!.terms!;
      expect(terms.length).toBeGreaterThanOrEqual(1);
      const termNames = terms.map((t) => t.term);
      expect(termNames.some((t) => t.includes('Tenant'))).toBe(true);
    });
  });

  it('handles empty content', () => {
    const result = parser.parse('');
    expect(result.project?.name).toBe('Untitled Project');
  });

  it('handles content with only a heading and description', () => {
    const content = `# SimpleApp

A simple application for testing.
`;
    const result = parser.parse(content);
    expect(result.project?.name).toBe('SimpleApp');
    expect(result.project?.description).toBe('A simple application for testing.');
  });

  it('handles content with no recognizable sections', () => {
    const content = `# AnotherApp

Just some random text that does not match any section patterns.
More text here without any bullets or structure.
`;
    const result = parser.parse(content);
    expect(result.project?.name).toBe('AnotherApp');
    // Should not crash, just have minimal data
  });

  it('extracts multiple forbidden patterns from NEVER statements', () => {
    const content = `# Test

## Forbidden Patterns
- NEVER use eval — use safe alternatives
- NEVER use setTimeout with strings — use function callbacks
`;
    const result = parser.parse(content);
    expect(result.conventions?.forbidden).toBeDefined();
    expect(result.conventions!.forbidden!.length).toBeGreaterThanOrEqual(2);
  });
});
