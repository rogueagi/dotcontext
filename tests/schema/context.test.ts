import { describe, it, expect } from 'vitest';
import {
  projectSchema,
  conventionsSchema,
  architectureSchema,
  learningsSchema,
  workflowsSchema,
  glossarySchema,
  contextSchema,
  stackSchema,
} from '../../src/schema/context.schema.js';

describe('projectSchema', () => {
  it('parses a valid project with all fields', () => {
    const input = {
      name: 'TestApp',
      description: 'A test app',
      version: '1.0.0',
      stack: {
        language: 'TypeScript',
        runtime: 'Node.js 20',
        framework: 'Next.js 15',
      },
      structure: { source: 'src/', tests: 'tests/' },
      key_files: [{ path: 'tsconfig.json', purpose: 'TypeScript config' }],
    };
    const result = projectSchema.parse(input);
    expect(result.name).toBe('TestApp');
    expect(result.description).toBe('A test app');
    expect(result.version).toBe('1.0.0');
    expect(result.stack?.language).toBe('TypeScript');
    expect(result.structure?.source).toBe('src/');
    expect(result.key_files).toHaveLength(1);
    expect(result.key_files![0].path).toBe('tsconfig.json');
  });

  it('fails when name is missing', () => {
    const input = { description: 'No name project' };
    expect(() => projectSchema.parse(input)).toThrow();
  });

  it('parses minimal project with only name', () => {
    const result = projectSchema.parse({ name: 'Minimal' });
    expect(result.name).toBe('Minimal');
    expect(result.description).toBeUndefined();
    expect(result.version).toBeUndefined();
    expect(result.stack).toBeUndefined();
    expect(result.structure).toBeUndefined();
    expect(result.key_files).toBeUndefined();
  });
});

describe('stackSchema', () => {
  it('allows extra fields via passthrough', () => {
    const input = {
      language: 'TypeScript',
      custom_tool: 'MyCustomTool',
      ci_cd: 'GitHub Actions',
    };
    const result = stackSchema.parse(input);
    expect(result.language).toBe('TypeScript');
    expect((result as Record<string, unknown>)['custom_tool']).toBe('MyCustomTool');
    expect((result as Record<string, unknown>)['ci_cd']).toBe('GitHub Actions');
  });

  it('parses with all standard fields', () => {
    const input = {
      language: 'TypeScript',
      runtime: 'Node.js',
      framework: 'Express',
      database: 'MongoDB',
      styling: 'CSS Modules',
      testing: 'Jest',
      deployment: 'AWS',
      package_manager: 'pnpm',
    };
    const result = stackSchema.parse(input);
    expect(result.language).toBe('TypeScript');
    expect(result.package_manager).toBe('pnpm');
  });
});

describe('conventionsSchema', () => {
  it('parses valid conventions with all fields', () => {
    const input = {
      code_style: [
        { rule: 'Use early returns' },
        { rule: 'Prefer const', examples: { good: 'const x = 1', bad: 'let x = 1' } },
      ],
      naming: { files: 'kebab-case', components: 'PascalCase' },
      patterns: { error_handling: 'Use custom error classes' },
      forbidden: [
        { pattern: 'console.log', use_instead: 'logger' },
      ],
    };
    const result = conventionsSchema.parse(input);
    expect(result.code_style).toHaveLength(2);
    expect(result.code_style![0].rule).toBe('Use early returns');
    expect(result.code_style![1].examples?.good).toBe('const x = 1');
    expect(result.naming?.files).toBe('kebab-case');
    expect(result.patterns?.error_handling).toBe('Use custom error classes');
    expect(result.forbidden).toHaveLength(1);
    expect(result.forbidden![0].pattern).toBe('console.log');
  });

  it('fails when code_style rule has no rule field', () => {
    const input = {
      code_style: [{ description: 'This is wrong' }],
    };
    expect(() => conventionsSchema.parse(input)).toThrow();
  });

  it('fails when forbidden pattern has no use_instead field', () => {
    const input = {
      forbidden: [{ pattern: 'console.log' }],
    };
    expect(() => conventionsSchema.parse(input)).toThrow();
  });

  it('parses empty conventions', () => {
    const result = conventionsSchema.parse({});
    expect(result.code_style).toBeUndefined();
    expect(result.naming).toBeUndefined();
    expect(result.forbidden).toBeUndefined();
  });
});

describe('architectureSchema', () => {
  it('parses valid architecture with decisions', () => {
    const input = {
      overview: 'A microservices platform.',
      decisions: [
        {
          id: 'ADR-001',
          title: 'Use Event Sourcing',
          date: '2024-01-15',
          status: 'accepted',
          context: 'Need audit trail',
          decision: 'Adopt event sourcing for all state changes.',
          consequences: 'Increased complexity.',
        },
      ],
      boundaries: [
        { name: 'API Gateway', description: 'Single entry point for all requests' },
      ],
    };
    const result = architectureSchema.parse(input);
    expect(result.overview).toBe('A microservices platform.');
    expect(result.decisions).toHaveLength(1);
    expect(result.decisions![0].id).toBe('ADR-001');
    expect(result.decisions![0].consequences).toBe('Increased complexity.');
    expect(result.boundaries).toHaveLength(1);
    expect(result.boundaries![0].name).toBe('API Gateway');
  });

  it('fails when a decision is missing id', () => {
    const input = {
      decisions: [{ title: 'No ID', decision: 'Something' }],
    };
    expect(() => architectureSchema.parse(input)).toThrow();
  });

  it('fails when a decision is missing decision field', () => {
    const input = {
      decisions: [{ id: 'ADR-001', title: 'Missing decision field' }],
    };
    expect(() => architectureSchema.parse(input)).toThrow();
  });
});

describe('learningsSchema', () => {
  it('parses valid learnings', () => {
    const input = {
      learnings: [
        {
          id: 'L-001',
          title: 'DB connections in serverless',
          date: '2024-06-01',
          description: 'Always pool connections in Lambda.',
          tags: ['aws', 'lambda', 'database'],
        },
      ],
    };
    const result = learningsSchema.parse(input);
    expect(result.learnings).toHaveLength(1);
    expect(result.learnings![0].id).toBe('L-001');
    expect(result.learnings![0].tags).toContain('lambda');
  });

  it('allows learnings without optional fields', () => {
    const input = {
      learnings: [
        { id: 'L-002', title: 'Something', description: 'Details here' },
      ],
    };
    const result = learningsSchema.parse(input);
    expect(result.learnings![0].date).toBeUndefined();
    expect(result.learnings![0].tags).toBeUndefined();
  });

  it('parses empty learnings object', () => {
    const result = learningsSchema.parse({});
    expect(result.learnings).toBeUndefined();
  });
});

describe('workflowsSchema', () => {
  it('parses valid workflows', () => {
    const input = {
      workflows: [
        { name: 'Deploy', steps: ['Build', 'Test', 'Push', 'Deploy'] },
      ],
      commands: { build: 'npm run build', test: 'npm test' },
    };
    const result = workflowsSchema.parse(input);
    expect(result.workflows).toHaveLength(1);
    expect(result.workflows![0].name).toBe('Deploy');
    expect(result.workflows![0].steps).toHaveLength(4);
    expect(result.commands?.build).toBe('npm run build');
  });

  it('fails when workflow has no steps', () => {
    const input = {
      workflows: [{ name: 'No steps' }],
    };
    expect(() => workflowsSchema.parse(input)).toThrow();
  });
});

describe('glossarySchema', () => {
  it('parses valid glossary', () => {
    const input = {
      terms: [
        { term: 'API', definition: 'Application Programming Interface', aliases: ['api'] },
        { term: 'SDK', definition: 'Software Development Kit' },
      ],
    };
    const result = glossarySchema.parse(input);
    expect(result.terms).toHaveLength(2);
    expect(result.terms![0].aliases).toContain('api');
    expect(result.terms![1].aliases).toBeUndefined();
  });
});

describe('contextSchema (full ContextData)', () => {
  it('validates a full context with all sections', () => {
    const input = {
      project: { name: 'FullApp', description: 'Full test', version: '2.0.0' },
      conventions: {
        code_style: [{ rule: 'Use strict mode' }],
        naming: { vars: 'camelCase' },
        forbidden: [{ pattern: 'eval', use_instead: 'Function constructor' }],
      },
      architecture: {
        overview: 'Layered architecture.',
        decisions: [{ id: 'ADR-001', title: 'Layered', decision: 'Use layered arch.' }],
        boundaries: [{ name: 'DB', description: 'Database layer' }],
      },
      learnings: {
        learnings: [{ id: 'L-001', title: 'Test', description: 'A learning' }],
      },
      workflows: {
        workflows: [{ name: 'CI', steps: ['Lint', 'Test', 'Build'] }],
        commands: { ci: 'npm run ci' },
      },
      glossary: {
        terms: [{ term: 'CI', definition: 'Continuous Integration' }],
      },
      overrides: { claude: 'Extra instructions for Claude' },
    };
    const result = contextSchema.parse(input);
    expect(result.project.name).toBe('FullApp');
    expect(result.conventions?.code_style).toHaveLength(1);
    expect(result.architecture?.overview).toBe('Layered architecture.');
    expect(result.learnings?.learnings).toHaveLength(1);
    expect(result.workflows?.commands?.ci).toBe('npm run ci');
    expect(result.glossary?.terms).toHaveLength(1);
    expect(result.overrides?.claude).toBe('Extra instructions for Claude');
  });

  it('validates with only required project field', () => {
    const result = contextSchema.parse({ project: { name: 'Minimal' } });
    expect(result.project.name).toBe('Minimal');
    expect(result.conventions).toBeUndefined();
    expect(result.architecture).toBeUndefined();
    expect(result.learnings).toBeUndefined();
    expect(result.workflows).toBeUndefined();
    expect(result.glossary).toBeUndefined();
    expect(result.overrides).toBeUndefined();
  });

  it('allows empty optional sections', () => {
    const result = contextSchema.parse({
      project: { name: 'TestApp' },
      conventions: {},
      architecture: {},
      learnings: {},
      workflows: {},
      glossary: {},
    });
    expect(result.project.name).toBe('TestApp');
    expect(result.conventions).toBeDefined();
    expect(result.conventions?.code_style).toBeUndefined();
  });

  it('fails when project is missing entirely', () => {
    expect(() => contextSchema.parse({})).toThrow();
  });

  it('fails when project has wrong type', () => {
    expect(() => contextSchema.parse({ project: 'not an object' })).toThrow();
  });
});
