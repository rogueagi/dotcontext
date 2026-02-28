import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  scanPackageJson,
  scanTsConfig,
  scanFileStructure,
  scanExistingRules,
  scan,
} from '../../src/scanner/index.js';

describe('scanPackageJson', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dotcontext-pkg-test-'));
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('extracts name and version from package.json', async () => {
    const pkg = {
      name: 'my-test-project',
      version: '2.3.1',
      description: 'A test project',
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.name).toBe('my-test-project');
    expect(result.version).toBe('2.3.1');
    expect(result.description).toBe('A test project');
  });

  it('detects framework from dependencies', async () => {
    const pkg = {
      name: 'next-app',
      dependencies: { next: '^14.0.0', react: '^18.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.framework).toBe('Next.js');
  });

  it('detects TypeScript language', async () => {
    const pkg = {
      name: 'ts-app',
      devDependencies: { typescript: '^5.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.language).toBe('TypeScript');
  });

  it('detects JavaScript when no typescript dep', async () => {
    const pkg = {
      name: 'js-app',
      dependencies: { express: '^4.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.language).toBe('JavaScript');
  });

  it('detects testing framework', async () => {
    const pkg = {
      name: 'tested-app',
      devDependencies: { vitest: '^1.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.testing).toBe('Vitest');
  });

  it('detects styling library', async () => {
    const pkg = {
      name: 'styled-app',
      devDependencies: { tailwindcss: '^3.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.styling).toBe('Tailwind CSS');
  });

  it('detects database library', async () => {
    const pkg = {
      name: 'db-app',
      dependencies: { '@prisma/client': '^5.0.0' },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.database).toBe('Prisma');
  });

  it('extracts scripts as commands', async () => {
    const pkg = {
      name: 'scripts-app',
      scripts: {
        dev: 'next dev',
        build: 'next build',
        test: 'vitest run',
      },
    };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    const result = await scanPackageJson(tempDir);
    expect(result.commands).toBeDefined();
    expect(result.commands!['dev']).toBe('next dev');
    expect(result.commands!['build']).toBe('next build');
    expect(result.commands!['test']).toBe('vitest run');
  });

  it('detects package manager from lockfile', async () => {
    const pkg = { name: 'locked-app' };
    await writeFile(join(tempDir, 'package.json'), JSON.stringify(pkg));
    await writeFile(join(tempDir, 'pnpm-lock.yaml'), '# lockfile');
    const result = await scanPackageJson(tempDir);
    expect(result.packageManager).toBe('pnpm');
    // Clean up lockfile so it doesn't affect other tests
    await rm(join(tempDir, 'pnpm-lock.yaml'), { force: true });
  });

  it('returns suggestions when no package.json', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'dotcontext-empty-'));
    const result = await scanPackageJson(emptyDir);
    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.suggestions.some((s) => s.includes('No package.json'))).toBe(true);
    await rm(emptyDir, { recursive: true, force: true });
  });
});

describe('scanTsConfig', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dotcontext-tsconfig-test-'));
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('returns null when no tsconfig.json', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'dotcontext-nots-'));
    const result = await scanTsConfig(emptyDir);
    expect(result).toBeNull();
    await rm(emptyDir, { recursive: true, force: true });
  });

  it('parses tsconfig.json correctly', async () => {
    const tsconfig = {
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        strict: true,
        jsx: 'react-jsx',
        rootDir: 'src',
        outDir: 'dist',
      },
    };
    await writeFile(join(tempDir, 'tsconfig.json'), JSON.stringify(tsconfig));
    const result = await scanTsConfig(tempDir);
    expect(result).not.toBeNull();
    expect(result!.strict).toBe(true);
    expect(result!.target).toBe('ES2022');
    expect(result!.module).toBe('NodeNext');
    expect(result!.jsx).toBe('react-jsx');
    expect(result!.rootDir).toBe('src');
    expect(result!.outDir).toBe('dist');
  });

  it('detects strict mode disabled', async () => {
    const tsconfig = {
      compilerOptions: { target: 'ES2020' },
    };
    await writeFile(join(tempDir, 'tsconfig.json'), JSON.stringify(tsconfig));
    const result = await scanTsConfig(tempDir);
    expect(result!.strict).toBe(false);
    expect(result!.suggestions.some((s) => s.includes('strict mode'))).toBe(true);
  });

  it('detects path aliases', async () => {
    const tsconfig = {
      compilerOptions: {
        baseUrl: '.',
        paths: { '@/*': ['./src/*'], '@components/*': ['./src/components/*'] },
      },
    };
    await writeFile(join(tempDir, 'tsconfig.json'), JSON.stringify(tsconfig));
    const result = await scanTsConfig(tempDir);
    expect(result!.paths).toBeDefined();
    expect(result!.paths!['@/*']).toContain('./src/*');
    expect(result!.suggestions.some((s) => s.includes('Path aliases'))).toBe(true);
  });

  it('handles JSONC with comments and trailing commas', async () => {
    const jsonc = `{
  // This is a comment
  "compilerOptions": {
    "target": "ES2022",
    "strict": true,
    /* Multi-line
       comment */
  },
}`;
    await writeFile(join(tempDir, 'tsconfig.json'), jsonc);
    const result = await scanTsConfig(tempDir);
    expect(result).not.toBeNull();
    expect(result!.target).toBe('ES2022');
    expect(result!.strict).toBe(true);
  });
});

describe('scanFileStructure', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dotcontext-files-test-'));
    // Create a realistic project structure
    await mkdir(join(tempDir, 'src', 'components'), { recursive: true });
    await mkdir(join(tempDir, 'src', 'utils'), { recursive: true });
    await mkdir(join(tempDir, 'src', 'app', 'api'), { recursive: true });
    await mkdir(join(tempDir, 'tests'), { recursive: true });
    await mkdir(join(tempDir, 'prisma'), { recursive: true });

    // Create files
    await writeFile(join(tempDir, 'src', 'index.ts'), 'export {};');
    await writeFile(join(tempDir, 'src', 'components', 'Button.tsx'), 'export const Button = () => null;');
    await writeFile(join(tempDir, 'src', 'utils', 'helpers.ts'), 'export {};');
    await writeFile(join(tempDir, 'src', 'app', 'page.tsx'), 'export default function Page() {}');
    await writeFile(join(tempDir, 'src', 'app', 'api', 'route.ts'), 'export {};');
    await writeFile(join(tempDir, 'tests', 'example.test.ts'), 'test("it works", () => {});');
    await writeFile(join(tempDir, 'prisma', 'schema.prisma'), 'datasource db {}');
    await writeFile(join(tempDir, 'tsconfig.json'), '{}');
    await writeFile(join(tempDir, 'README.md'), '# Test');
    await writeFile(join(tempDir, 'package.json'), '{}');
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('maps directories to purposes', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.structure).toBeDefined();
    expect(result.structure['src']).toBe('Source code');
    expect(result.structure['tests']).toBe('Test files');
    expect(result.structure['prisma']).toBe('Prisma ORM schema & migrations');
  });

  it('maps second-level src directories', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.structure['src/components']).toBe('UI components');
    expect(result.structure['src/utils']).toBe('Utility functions');
    expect(result.structure['src/app']).toBe('Application entry / routes (App Router)');
  });

  it('counts files by extension', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.fileCounts['.ts']).toBeGreaterThanOrEqual(3);
    expect(result.fileCounts['.tsx']).toBeGreaterThanOrEqual(2);
  });

  it('detects key files', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.keyFiles).toContain('README.md');
    expect(result.keyFiles).toContain('tsconfig.json');
    expect(result.keyFiles).toContain('prisma/schema.prisma');
  });

  it('reports total file count', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.totalFiles).toBeGreaterThanOrEqual(7);
  });

  it('detects Next.js App Router pattern', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.patterns).toContain('Next.js App Router');
  });

  it('detects API routes pattern', async () => {
    const result = await scanFileStructure(tempDir);
    expect(result.patterns).toContain('API routes');
  });
});

describe('scanExistingRules', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dotcontext-rules-test-'));
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('detects known AI context files', async () => {
    await writeFile(join(tempDir, '.cursorrules'), '# My rules');
    await writeFile(join(tempDir, 'CLAUDE.md'), '# Claude context');
    await mkdir(join(tempDir, '.github'), { recursive: true });
    await writeFile(join(tempDir, '.github', 'copilot-instructions.md'), '# Copilot');

    const result = await scanExistingRules(tempDir);
    expect(result.files.length).toBeGreaterThanOrEqual(3);

    const tools = result.detectedTools;
    expect(tools).toContain('Cursor');
    expect(tools).toContain('Claude Code');
    expect(tools).toContain('GitHub Copilot');
  });

  it('reports file sizes', async () => {
    const result = await scanExistingRules(tempDir);
    for (const file of result.files) {
      expect(file.size).toBeGreaterThan(0);
    }
  });

  it('provides suggestions for detected files', async () => {
    const result = await scanExistingRules(tempDir);
    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.suggestions.some((s) => s.includes('existing AI context'))).toBe(true);
  });

  it('returns empty when no rules files exist', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'dotcontext-norules-'));
    const result = await scanExistingRules(emptyDir);
    expect(result.files).toHaveLength(0);
    expect(result.detectedTools).toHaveLength(0);
    await rm(emptyDir, { recursive: true, force: true });
  });
});

describe('scan() integration', () => {
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'dotcontext-scan-int-'));
    // Create a minimal project
    await mkdir(join(tempDir, 'src'), { recursive: true });
    await writeFile(join(tempDir, 'src', 'index.ts'), 'export {};');
    await writeFile(
      join(tempDir, 'package.json'),
      JSON.stringify({
        name: 'integration-test-app',
        version: '1.0.0',
        description: 'An integration test project',
        dependencies: { next: '^14.0.0', react: '^18.0.0' },
        devDependencies: { typescript: '^5.0.0', vitest: '^1.0.0' },
        scripts: { dev: 'next dev', build: 'next build', test: 'vitest run' },
      }),
    );
    await writeFile(
      join(tempDir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { target: 'ES2022', strict: true },
      }),
    );
  });

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('returns a ScanResult with project, conventions, workflows, and suggestions', async () => {
    const result = await scan(tempDir);
    expect(result).toBeDefined();
    expect(result.project).toBeDefined();
    expect(result.conventions).toBeDefined();
    expect(result.workflows).toBeDefined();
    expect(result.suggestions).toBeDefined();
    expect(Array.isArray(result.suggestions)).toBe(true);
  });

  it('detects project name from package.json', async () => {
    const result = await scan(tempDir);
    expect(result.project.name).toBe('integration-test-app');
  });

  it('detects framework and language', async () => {
    const result = await scan(tempDir);
    expect(result.project.stack).toBeDefined();
    expect(result.project.stack!.language).toBe('TypeScript');
    expect(result.project.stack!.framework).toBe('Next.js');
  });

  it('detects testing framework', async () => {
    const result = await scan(tempDir);
    expect(result.project.stack!.testing).toBe('Vitest');
  });

  it('extracts workflow commands from scripts', async () => {
    const result = await scan(tempDir);
    expect(result.workflows.commands).toBeDefined();
    expect(result.workflows.commands!['dev']).toBe('next dev');
    expect(result.workflows.commands!['build']).toBe('next build');
  });

  it('detects tsconfig strict mode in conventions', async () => {
    const result = await scan(tempDir);
    expect(result.conventions.code_style).toBeDefined();
    const rules = result.conventions.code_style!.map((r) => r.rule);
    expect(rules.some((r) => r.includes('strict mode'))).toBe(true);
  });
});
