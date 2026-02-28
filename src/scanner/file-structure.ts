import fg from 'fast-glob';
import { access } from 'node:fs/promises';
import { join, extname, dirname, relative } from 'node:path';
import { constants } from 'node:fs';

export interface FileStructureScanResult {
  /** Map of directory name to detected purpose */
  structure: Record<string, string>;
  /** Detected architectural patterns */
  patterns: string[];
  /** File count by extension */
  fileCounts: Record<string, number>;
  /** Key files found */
  keyFiles: string[];
  /** Total file count (excluding ignored dirs) */
  totalFiles: number;
  suggestions: string[];
}

const IGNORED_DIRS = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.output',
  '.cache',
  '.turbo',
  '.vercel',
  '__pycache__',
  '.mypy_cache',
  '.pytest_cache',
  'vendor',
  '.idea',
  '.vscode',
  'out',
  '.parcel-cache',
];

const DIR_PURPOSE_MAP: Record<string, string> = {
  src: 'Source code',
  lib: 'Library / shared modules',
  app: 'Application entry / routes (App Router)',
  pages: 'Page routes (Pages Router)',
  components: 'UI components',
  hooks: 'Custom hooks',
  utils: 'Utility functions',
  helpers: 'Helper functions',
  types: 'Type definitions',
  interfaces: 'Interface definitions',
  models: 'Data models',
  services: 'Service layer',
  controllers: 'Controllers',
  middleware: 'Middleware',
  routes: 'Route definitions',
  api: 'API routes / handlers',
  config: 'Configuration',
  constants: 'Constants',
  assets: 'Static assets',
  public: 'Public static files',
  static: 'Static files',
  styles: 'Stylesheets',
  css: 'CSS files',
  images: 'Image assets',
  fonts: 'Font files',
  scripts: 'Build / utility scripts',
  tools: 'Development tools',
  tests: 'Test files',
  test: 'Test files',
  __tests__: 'Test files (Jest convention)',
  spec: 'Test specifications',
  e2e: 'End-to-end tests',
  fixtures: 'Test fixtures',
  mocks: 'Test mocks',
  docs: 'Documentation',
  prisma: 'Prisma ORM schema & migrations',
  migrations: 'Database migrations',
  seeds: 'Database seed data',
  db: 'Database layer',
  database: 'Database layer',
  store: 'State management',
  stores: 'State management',
  state: 'State management',
  reducers: 'Redux reducers',
  actions: 'Redux actions',
  slices: 'Redux Toolkit slices',
  features: 'Feature modules',
  modules: 'Application modules',
  packages: 'Monorepo packages',
  apps: 'Monorepo applications',
  shared: 'Shared code',
  common: 'Common utilities',
  core: 'Core modules',
  layouts: 'Layout components',
  templates: 'Template files',
  views: 'View components / templates',
  guards: 'Route / auth guards',
  pipes: 'Data transformation pipes',
  decorators: 'Decorators',
  validators: 'Validation logic',
  schemas: 'Schema definitions',
  schema: 'Schema definitions',
  i18n: 'Internationalization',
  locales: 'Locale translations',
  plugins: 'Plugin modules',
  adapters: 'Adapter layer',
  repositories: 'Repository pattern',
  entities: 'Entity definitions',
  dtos: 'Data transfer objects',
  events: 'Event definitions',
  jobs: 'Background jobs',
  workers: 'Worker threads / processes',
  queues: 'Job queues',
  emails: 'Email templates',
  notifications: 'Notification handling',
  generators: 'Code generators',
  parser: 'Parser modules',
  scanner: 'Scanner / analysis modules',
  commands: 'CLI commands',
};

const KEY_FILE_PATTERNS = [
  'README.md',
  'README',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'Dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  '.env.example',
  '.env.local.example',
  'prisma/schema.prisma',
  'drizzle.config.ts',
  'drizzle.config.js',
  'tailwind.config.ts',
  'tailwind.config.js',
  'next.config.ts',
  'next.config.js',
  'next.config.mjs',
  'vite.config.ts',
  'vite.config.js',
  'vitest.config.ts',
  'vitest.config.js',
  'jest.config.ts',
  'jest.config.js',
  'playwright.config.ts',
  'cypress.config.ts',
  '.eslintrc.json',
  '.eslintrc.js',
  'eslint.config.js',
  'eslint.config.mjs',
  '.prettierrc',
  '.prettierrc.json',
  'prettier.config.js',
  'turbo.json',
  'lerna.json',
  'nx.json',
  'pnpm-workspace.yaml',
  'Makefile',
  'Procfile',
  'vercel.json',
  'netlify.toml',
  'fly.toml',
  'render.yaml',
  'serverless.yml',
  'wrangler.toml',
  'tsconfig.json',
  'jsconfig.json',
  'babel.config.js',
  'webpack.config.js',
  '.github/workflows/*.yml',
  '.github/workflows/*.yaml',
  'Cargo.toml',
  'go.mod',
  'pyproject.toml',
  'setup.py',
  'Gemfile',
  'composer.json',
];

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function scanFileStructure(
  projectRoot: string,
): Promise<FileStructureScanResult> {
  const result: FileStructureScanResult = {
    structure: {},
    patterns: [],
    fileCounts: {},
    keyFiles: [],
    totalFiles: 0,
    suggestions: [],
  };

  // Build ignore patterns
  const ignorePatterns = IGNORED_DIRS.map((d) => `**/${d}/**`);

  // Get all files
  let allFiles: string[];
  try {
    allFiles = await fg('**/*', {
      cwd: projectRoot,
      dot: true,
      onlyFiles: true,
      ignore: ignorePatterns,
    });
  } catch {
    result.suggestions.push('Could not scan project directory.');
    return result;
  }

  result.totalFiles = allFiles.length;

  // Count files by extension
  for (const file of allFiles) {
    const ext = extname(file).toLowerCase() || '(no extension)';
    result.fileCounts[ext] = (result.fileCounts[ext] ?? 0) + 1;
  }

  // Map top-level directories to purposes
  const topLevelDirs = new Set<string>();
  for (const file of allFiles) {
    const parts = file.split('/');
    if (parts.length > 1) {
      topLevelDirs.add(parts[0]);
    }
  }

  for (const dir of topLevelDirs) {
    const purpose = DIR_PURPOSE_MAP[dir];
    if (purpose) {
      result.structure[dir] = purpose;
    }
  }

  // Also check second-level dirs (e.g., src/app, src/components)
  const secondLevelDirs = new Set<string>();
  for (const file of allFiles) {
    const parts = file.split('/');
    if (parts.length > 2 && parts[0] === 'src') {
      secondLevelDirs.add(parts[1]);
    }
  }

  for (const dir of secondLevelDirs) {
    const purpose = DIR_PURPOSE_MAP[dir];
    if (purpose) {
      result.structure[`src/${dir}`] = purpose;
    }
  }

  // Detect patterns
  const dirSet = new Set(allFiles.map((f) => dirname(f)));
  const fileSet = new Set(allFiles);

  // Monorepo detection
  if (topLevelDirs.has('packages') || topLevelDirs.has('apps')) {
    result.patterns.push('Monorepo');
    if (fileSet.has('pnpm-workspace.yaml')) {
      result.patterns.push('pnpm workspace');
    }
    if (fileSet.has('turbo.json')) {
      result.patterns.push('Turborepo');
    }
    if (fileSet.has('lerna.json')) {
      result.patterns.push('Lerna');
    }
    if (fileSet.has('nx.json')) {
      result.patterns.push('Nx');
    }
  }

  // Next.js App Router detection
  const hasAppRouter =
    [...dirSet].some((d) => d === 'src/app' || d.startsWith('src/app/') || d === 'app' || d.startsWith('app/'));
  if (hasAppRouter) {
    result.patterns.push('Next.js App Router');
  }

  // Next.js Pages Router detection
  const hasPagesRouter =
    [...dirSet].some((d) => d === 'src/pages' || d.startsWith('src/pages/') || d === 'pages' || d.startsWith('pages/'));
  if (hasPagesRouter) {
    result.patterns.push('Next.js Pages Router');
  }

  // API routes
  const hasApiRoutes = [...dirSet].some(
    (d) =>
      d.includes('api/') ||
      d.endsWith('/api') ||
      [...fileSet].some((f) => f.includes('/route.ts') || f.includes('/route.js')),
  );
  if (hasApiRoutes) {
    result.patterns.push('API routes');
  }

  // Server components (check for 'use client' pattern — presence implies server-first)
  const tsxFiles = allFiles.filter((f) => f.endsWith('.tsx') || f.endsWith('.jsx'));
  if (tsxFiles.length > 0 && hasAppRouter) {
    result.patterns.push('React Server Components');
  }

  // Detect key files
  for (const pattern of KEY_FILE_PATTERNS) {
    if (pattern.includes('*')) {
      // Glob pattern
      try {
        const matches = await fg(pattern, {
          cwd: projectRoot,
          dot: true,
          onlyFiles: true,
        });
        for (const match of matches) {
          result.keyFiles.push(match);
        }
      } catch {
        // Skip glob errors
      }
    } else {
      if (await fileExists(join(projectRoot, pattern))) {
        result.keyFiles.push(pattern);
      }
    }
  }

  // Suggestions
  if (!result.keyFiles.includes('README.md') && !result.keyFiles.includes('README')) {
    result.suggestions.push('No README found — consider adding one.');
  }

  if (
    !result.keyFiles.includes('.env.example') &&
    !result.keyFiles.includes('.env.local.example')
  ) {
    const envExists = await fileExists(join(projectRoot, '.env'));
    const envLocalExists = await fileExists(join(projectRoot, '.env.local'));
    if (envExists || envLocalExists) {
      result.suggestions.push(
        'Environment files found but no .env.example — consider adding one for documentation.',
      );
    }
  }

  if (result.totalFiles === 0) {
    result.suggestions.push('No files found in project — is the path correct?');
  }

  return result;
}
