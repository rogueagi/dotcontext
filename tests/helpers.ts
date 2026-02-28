import type { ContextData } from '../src/schema/context.schema.js';

/**
 * Create a ContextData object with sensible defaults for testing.
 * Only `project.name` is required; everything else can be overridden.
 */
export function createTestContext(overrides?: Partial<ContextData>): ContextData {
  return {
    project: {
      name: 'TestApp',
      ...(overrides?.project ?? {}),
    },
    conventions: overrides?.conventions,
    architecture: overrides?.architecture,
    learnings: overrides?.learnings,
    workflows: overrides?.workflows,
    glossary: overrides?.glossary,
    overrides: overrides?.overrides,
  };
}

/**
 * Create a full ContextData object with all sections populated.
 */
export function createFullTestContext(): ContextData {
  return {
    project: {
      name: 'TestApp',
      description: 'A test application for dotcontext',
      version: '1.0.0',
      stack: {
        language: 'TypeScript',
        runtime: 'Node.js 20',
        framework: 'Next.js 15',
        database: 'PostgreSQL via Prisma',
        styling: 'Tailwind CSS',
        testing: 'Vitest',
        deployment: 'Vercel',
        package_manager: 'npm',
      },
      structure: {
        source: 'src/',
        tests: 'tests/',
        components: 'src/components/',
        api: 'src/app/api/',
      },
      key_files: [
        { path: 'prisma/schema.prisma', purpose: 'Database schema' },
        { path: 'src/middleware.ts', purpose: 'Auth middleware' },
      ],
    },
    conventions: {
      code_style: [
        { rule: 'Use early returns to avoid deep nesting' },
        { rule: 'Prefer named exports over default exports' },
        { rule: 'Use type imports for type-only imports' },
      ],
      naming: {
        files: 'kebab-case',
        components: 'PascalCase',
        functions: 'camelCase',
      },
      patterns: {
        error_handling: 'Use custom error classes that extend AppError.',
      },
      forbidden: [
        { pattern: 'console.log', use_instead: 'logger from src/lib/logger.ts' },
        { pattern: 'any type', use_instead: 'unknown with type guards' },
      ],
    },
    architecture: {
      overview: 'A multi-tenant SaaS platform with row-level security.',
      decisions: [
        {
          id: 'ADR-001',
          title: 'Use App Router',
          date: '2024-03-15',
          status: 'accepted',
          decision: 'All new routes use App Router.',
          consequences: 'No getServerSideProps available.',
        },
      ],
      boundaries: [
        { name: 'Auth boundary', description: 'All auth logic in src/lib/auth.ts' },
      ],
    },
    learnings: {
      learnings: [
        {
          id: 'L-001',
          title: 'Prisma migrate dev breaks in CI',
          date: '2024-07-15',
          description: 'Always use prisma migrate deploy in CI.',
          tags: ['prisma', 'ci'],
        },
      ],
    },
    workflows: {
      workflows: [
        {
          name: 'Add API route',
          steps: ['Create route handler', 'Define Zod schema', 'Write tests'],
        },
      ],
      commands: {
        dev: 'npm run dev',
        test: 'npm test',
        lint: 'npm run lint',
      },
    },
    glossary: {
      terms: [
        { term: 'Organization', definition: 'A tenant in our multi-tenant system', aliases: ['org', 'tenant'] },
        { term: 'Member', definition: 'A user belonging to an organization' },
      ],
    },
  };
}
