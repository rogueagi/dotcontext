import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { constants } from 'node:fs';

export interface PackageJsonScanResult {
  name?: string;
  description?: string;
  version?: string;
  packageManager?: string;
  language?: string;
  runtime?: string;
  framework?: string;
  database?: string;
  testing?: string;
  styling?: string;
  deployment?: string;
  commands?: Record<string, string>;
  suggestions: string[];
}

const FRAMEWORK_MAP: Record<string, string> = {
  next: 'Next.js',
  react: 'React',
  vue: 'Vue',
  '@angular/core': 'Angular',
  svelte: 'Svelte',
  '@sveltejs/kit': 'SvelteKit',
  express: 'Express',
  fastify: 'Fastify',
  hono: 'Hono',
  '@nestjs/core': 'NestJS',
  nuxt: 'Nuxt',
  astro: 'Astro',
  gatsby: 'Gatsby',
  remix: 'Remix',
  '@remix-run/node': 'Remix',
  solid: 'SolidJS',
  'solid-js': 'SolidJS',
  qwik: 'Qwik',
  '@builder.io/qwik': 'Qwik',
};

const DATABASE_MAP: Record<string, string> = {
  prisma: 'Prisma',
  '@prisma/client': 'Prisma',
  drizzle: 'Drizzle',
  'drizzle-orm': 'Drizzle',
  mongoose: 'Mongoose',
  typeorm: 'TypeORM',
  sequelize: 'Sequelize',
  pg: 'PostgreSQL (pg)',
  mysql2: 'MySQL',
  'better-sqlite3': 'SQLite',
  knex: 'Knex',
  kysely: 'Kysely',
  '@supabase/supabase-js': 'Supabase',
  firebase: 'Firebase',
  'firebase-admin': 'Firebase',
};

const TESTING_MAP: Record<string, string> = {
  vitest: 'Vitest',
  jest: 'Jest',
  mocha: 'Mocha',
  playwright: 'Playwright',
  '@playwright/test': 'Playwright',
  cypress: 'Cypress',
  ava: 'AVA',
  tap: 'tap',
  'testing-library': 'Testing Library',
  '@testing-library/react': 'Testing Library',
  '@testing-library/jest-dom': 'Testing Library',
};

const STYLING_MAP: Record<string, string> = {
  tailwindcss: 'Tailwind CSS',
  'styled-components': 'styled-components',
  '@emotion/react': 'Emotion',
  '@emotion/styled': 'Emotion',
  sass: 'Sass',
  less: 'Less',
  'vanilla-extract': 'vanilla-extract',
  '@vanilla-extract/css': 'vanilla-extract',
  'styled-jsx': 'styled-jsx',
  '@stitches/react': 'Stitches',
};

const LOCKFILE_MAP: Record<string, string> = {
  'yarn.lock': 'yarn',
  'pnpm-lock.yaml': 'pnpm',
  'package-lock.json': 'npm',
  'bun.lockb': 'bun',
  'bun.lock': 'bun',
};

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function detectFromDeps(
  allDeps: Record<string, string>,
  map: Record<string, string>,
): string | undefined {
  for (const [pkg, label] of Object.entries(map)) {
    if (allDeps[pkg]) {
      return label;
    }
  }
  return undefined;
}

function detectDeployment(
  allDeps: Record<string, string>,
  scripts: Record<string, string>,
): string | undefined {
  if (allDeps['vercel'] || Object.values(scripts).some((s) => s.includes('vercel'))) {
    return 'Vercel';
  }
  if (allDeps['netlify-cli'] || Object.values(scripts).some((s) => s.includes('netlify'))) {
    return 'Netlify';
  }
  if (Object.values(scripts).some((s) => s.includes('docker'))) {
    return 'Docker';
  }
  if (allDeps['@aws-cdk/core'] || allDeps['aws-cdk-lib']) {
    return 'AWS CDK';
  }
  if (allDeps['serverless']) {
    return 'Serverless Framework';
  }
  if (allDeps['wrangler'] || allDeps['@cloudflare/workers-types']) {
    return 'Cloudflare Workers';
  }
  return undefined;
}

export async function scanPackageJson(projectRoot: string): Promise<PackageJsonScanResult> {
  const result: PackageJsonScanResult = {
    suggestions: [],
  };

  const pkgPath = join(projectRoot, 'package.json');
  if (!(await fileExists(pkgPath))) {
    result.suggestions.push('No package.json found — is this a Node.js project?');
    return result;
  }

  let pkg: Record<string, unknown>;
  try {
    const raw = await readFile(pkgPath, 'utf-8');
    pkg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    result.suggestions.push('package.json exists but could not be parsed.');
    return result;
  }

  // Basic info
  if (typeof pkg.name === 'string') result.name = pkg.name;
  if (typeof pkg.description === 'string') result.description = pkg.description;
  if (typeof pkg.version === 'string') result.version = pkg.version;

  // Merge all dependencies
  const deps = (pkg.dependencies ?? {}) as Record<string, string>;
  const devDeps = (pkg.devDependencies ?? {}) as Record<string, string>;
  const peerDeps = (pkg.peerDependencies ?? {}) as Record<string, string>;
  const allDeps: Record<string, string> = { ...peerDeps, ...devDeps, ...deps };

  // Language detection
  if (allDeps['typescript']) {
    result.language = 'TypeScript';
  } else {
    result.language = 'JavaScript';
  }

  // Runtime detection
  result.runtime = 'Node.js';
  if (allDeps['bun-types'] || allDeps['@types/bun']) {
    result.runtime = 'Bun';
  } else if (allDeps['@deno/shim-deno']) {
    result.runtime = 'Deno';
  }

  // Package manager detection via lockfiles
  for (const [lockfile, manager] of Object.entries(LOCKFILE_MAP)) {
    if (await fileExists(join(projectRoot, lockfile))) {
      result.packageManager = manager;
      break;
    }
  }
  // Fallback: check packageManager field in package.json
  if (!result.packageManager && typeof pkg.packageManager === 'string') {
    const pmField = pkg.packageManager as string;
    if (pmField.startsWith('pnpm')) result.packageManager = 'pnpm';
    else if (pmField.startsWith('yarn')) result.packageManager = 'yarn';
    else if (pmField.startsWith('bun')) result.packageManager = 'bun';
    else result.packageManager = 'npm';
  }
  if (!result.packageManager) {
    result.packageManager = 'npm';
  }

  // Stack detection
  result.framework = detectFromDeps(allDeps, FRAMEWORK_MAP);
  result.database = detectFromDeps(allDeps, DATABASE_MAP);
  result.testing = detectFromDeps(allDeps, TESTING_MAP);
  result.styling = detectFromDeps(allDeps, STYLING_MAP);

  const scripts = (pkg.scripts ?? {}) as Record<string, string>;
  result.deployment = detectDeployment(allDeps, scripts);

  // Extract scripts as workflow commands
  if (Object.keys(scripts).length > 0) {
    result.commands = {};
    for (const [name, cmd] of Object.entries(scripts)) {
      result.commands[name] = cmd;
    }
  }

  // Suggestions
  if (!result.framework) {
    result.suggestions.push('No framework detected — add framework info manually if applicable.');
  }
  if (!result.testing) {
    result.suggestions.push('No testing framework detected — consider adding tests.');
  }
  if (!result.database) {
    result.suggestions.push(
      'No database ORM/driver detected — add database info manually if applicable.',
    );
  }

  return result;
}
