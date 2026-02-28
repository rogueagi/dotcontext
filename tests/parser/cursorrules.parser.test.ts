import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CursorRulesParser } from '../../src/parser/cursorrules.parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, '..', 'fixtures');

describe('CursorRulesParser', () => {
  const parser = new CursorRulesParser();

  it('has correct metadata', () => {
    expect(parser.name).toBe('cursorrules');
    expect(parser.filePatterns).toContain('.cursorrules');
  });

  describe('parsing fixture file', () => {
    let result: ReturnType<CursorRulesParser['parse']>;

    it('parses without errors', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result).toBeDefined();
      expect(result.project).toBeDefined();
    });

    it('extracts project name from first heading', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.project?.name).toBe('TestProject');
    });

    it('parses tech stack bullets', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.project?.stack).toBeDefined();
      const stack = result.project!.stack as Record<string, string>;
      expect(stack['language']).toBe('TypeScript');
      expect(stack['framework']).toBe('React');
      expect(stack['database']).toBe('PostgreSQL');
    });

    it('extracts code style rules', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.conventions?.code_style).toBeDefined();
      const rules = result.conventions!.code_style!.map((r) => r.rule);
      expect(rules).toContain('Use early returns');
      expect(rules).toContain('Prefer named exports');
    });

    it('extracts naming conventions', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.conventions?.naming).toBeDefined();
      expect(result.conventions!.naming!['files']).toBe('kebab-case');
      expect(result.conventions!.naming!['components']).toBe('PascalCase');
    });

    it('extracts forbidden patterns', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.conventions?.forbidden).toBeDefined();
      const forbidden = result.conventions!.forbidden!;
      // Should find "any type" and "moment.js" from the Forbidden section
      const patterns = forbidden.map((f) => f.pattern);
      expect(patterns.some((p) => p.includes('any type'))).toBe(true);
      expect(patterns.some((p) => p.includes('moment.js'))).toBe(true);
    });

    it('extracts architecture overview', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.architecture?.overview).toBeDefined();
      expect(result.architecture!.overview).toContain('monolith');
    });

    it('extracts learnings from warnings section', async () => {
      const content = await readFile(
        join(fixturesDir, 'existing-cursorrules', '.cursorrules'),
        'utf-8',
      );
      result = parser.parse(content);
      expect(result.learnings?.learnings).toBeDefined();
      expect(result.learnings!.learnings!.length).toBeGreaterThan(0);
      const descriptions = result.learnings!.learnings!.map((l) => l.description);
      expect(descriptions.some((d) => d.includes('prisma'))).toBe(true);
    });
  });

  it('handles empty content', () => {
    const result = parser.parse('');
    expect(result.project?.name).toBe('Untitled Project');
  });

  it('parses content with only a heading', () => {
    const result = parser.parse('# My Project\n\nSome description.\n');
    expect(result.project?.name).toBe('My Project');
  });

  it('handles content with rules but no sections', () => {
    const content = `# QuickProject

## Rules
- Always use strict mode
- Always validate inputs
`;
    const result = parser.parse(content);
    expect(result.project?.name).toBe('QuickProject');
    expect(result.conventions?.code_style).toBeDefined();
    const rules = result.conventions!.code_style!.map((r) => r.rule);
    expect(rules).toContain('Always use strict mode');
    expect(rules).toContain('Always validate inputs');
  });
});
