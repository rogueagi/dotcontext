import type { ContextData } from '../schema/context.schema.js';
import { scanPackageJson } from './package-json.js';
import { scanTsConfig } from './tsconfig.js';
import { scanFileStructure } from './file-structure.js';
import { scanGitHistory } from './git-history.js';
import { scanExistingRules } from './existing-rules.js';
import { scanDependencyGraph } from './dependency-graph.js';

export interface ScanResult {
  project: Partial<ContextData['project']>;
  conventions: Partial<NonNullable<ContextData['conventions']>>;
  workflows: Partial<NonNullable<ContextData['workflows']>>;
  suggestions: string[];
}

export async function scan(projectRoot: string): Promise<ScanResult> {
  // Run all scanners in parallel
  const [packageJson, tsConfig, fileStructure, gitHistory, existingRules, dependencyGraph] =
    await Promise.all([
      scanPackageJson(projectRoot),
      scanTsConfig(projectRoot),
      scanFileStructure(projectRoot),
      scanGitHistory(projectRoot),
      scanExistingRules(projectRoot),
      scanDependencyGraph(projectRoot),
    ]);

  // Merge results into ScanResult
  const suggestions: string[] = [];

  // --- Build project ---
  const project: Partial<ContextData['project']> = {};

  if (packageJson.name) project.name = packageJson.name;
  if (packageJson.description) project.description = packageJson.description;
  if (packageJson.version) project.version = packageJson.version;

  // Build stack
  const stack: Record<string, string> = {};
  if (packageJson.language) stack.language = packageJson.language;
  if (packageJson.runtime) stack.runtime = packageJson.runtime;
  if (packageJson.framework) stack.framework = packageJson.framework;
  if (packageJson.database) stack.database = packageJson.database;
  if (packageJson.testing) stack.testing = packageJson.testing;
  if (packageJson.styling) stack.styling = packageJson.styling;
  if (packageJson.deployment) stack.deployment = packageJson.deployment;
  if (packageJson.packageManager) stack.package_manager = packageJson.packageManager;

  if (Object.keys(stack).length > 0) {
    project.stack = stack;
  }

  // Build structure from file scanner
  if (Object.keys(fileStructure.structure).length > 0) {
    project.structure = fileStructure.structure;
  }

  // Build key_files from multiple sources
  // Schema: Array<{ path: string, purpose: string }>
  const keyFilePaths = new Set<string>();
  const keyFiles: Array<{ path: string; purpose: string }> = [];

  // Add key files from file structure scanner
  for (const kf of fileStructure.keyFiles) {
    if (!keyFilePaths.has(kf)) {
      keyFilePaths.add(kf);
      keyFiles.push({ path: kf, purpose: inferKeyFilePurpose(kf) });
    }
  }

  // Add hub modules from dependency graph as key files
  for (const hub of dependencyGraph.hubModules) {
    const hubPath = hub.module;
    if (!keyFilePaths.has(hubPath)) {
      keyFilePaths.add(hubPath);
      keyFiles.push({
        path: hubPath,
        purpose: `Hub module (imported by ${hub.importedByCount} modules)`,
      });
    }
  }

  // Add hot files from git history as key files
  if (gitHistory) {
    for (const hotFile of gitHistory.hotFiles.slice(0, 5)) {
      if (!keyFilePaths.has(hotFile.file)) {
        keyFilePaths.add(hotFile.file);
        keyFiles.push({
          path: hotFile.file,
          purpose: `Frequently modified (${hotFile.changeCount} changes)`,
        });
      }
    }
  }

  if (keyFiles.length > 0) {
    project.key_files = keyFiles;
  }

  // --- Build conventions ---
  // Schema: code_style is Array<{ rule, examples? }>, patterns is Record<string, string>
  const conventions: Partial<NonNullable<ContextData['conventions']>> = {};

  // Build code_style rules from tsconfig analysis
  if (tsConfig) {
    const codeStyleRules: Array<{ rule: string }> = [];

    if (tsConfig.strict) {
      codeStyleRules.push({ rule: 'TypeScript strict mode is enabled' });
    }
    if (tsConfig.target) {
      codeStyleRules.push({ rule: `Compilation target: ${tsConfig.target}` });
    }
    if (tsConfig.module) {
      codeStyleRules.push({ rule: `Module system: ${tsConfig.module}` });
    }
    if (tsConfig.jsx) {
      codeStyleRules.push({ rule: `JSX transform: ${tsConfig.jsx}` });
    }
    if (tsConfig.experimentalDecorators) {
      codeStyleRules.push({ rule: 'Experimental decorators enabled' });
    }

    if (codeStyleRules.length > 0) {
      conventions.code_style = codeStyleRules;
    }

    // Build patterns record from path aliases and other detected patterns
    const patterns: Record<string, string> = {};

    if (tsConfig.paths && Object.keys(tsConfig.paths).length > 0) {
      for (const [alias, targets] of Object.entries(tsConfig.paths)) {
        patterns[`path_alias_${alias.replace(/[^a-zA-Z0-9]/g, '_')}`] =
          `Path alias: ${alias} -> ${targets.join(', ')}`;
      }
    }

    if (Object.keys(patterns).length > 0) {
      conventions.patterns = patterns;
    }
  }

  // Add architectural patterns from file structure to patterns record
  if (fileStructure.patterns.length > 0) {
    const existingPatterns = conventions.patterns ?? {};
    for (const p of fileStructure.patterns) {
      const key = `arch_${p.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      existingPatterns[key] = p;
    }
    conventions.patterns = existingPatterns;
  }

  // Add commit conventions from git history to patterns record
  if (gitHistory && gitHistory.commitConventions.length > 0) {
    const existingPatterns = conventions.patterns ?? {};
    for (const c of gitHistory.commitConventions) {
      const key = `git_${c.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      existingPatterns[key] = c;
    }
    conventions.patterns = existingPatterns;
  }

  // --- Build workflows ---
  const workflows: Partial<NonNullable<ContextData['workflows']>> = {};

  if (packageJson.commands && Object.keys(packageJson.commands).length > 0) {
    workflows.commands = packageJson.commands;
  }

  // --- Collect all suggestions ---
  suggestions.push(...packageJson.suggestions);
  if (tsConfig) suggestions.push(...tsConfig.suggestions);
  suggestions.push(...fileStructure.suggestions);
  if (gitHistory) suggestions.push(...gitHistory.suggestions);
  suggestions.push(...existingRules.suggestions);
  suggestions.push(...dependencyGraph.suggestions);

  // Add existing rules as suggestions
  if (existingRules.files.length > 0) {
    for (const file of existingRules.files) {
      suggestions.push(
        `Existing ${file.tool} config found at "${file.path}" (${formatBytes(file.size)}) — consider importing.`,
      );
    }
  }

  // Add general suggestions based on what's missing
  if (!project.name) {
    suggestions.push('Project name could not be detected — add it manually to project.yaml.');
  }

  if (!project.description) {
    suggestions.push(
      'No project description found — add one to project.yaml for better AI context.',
    );
  }

  return {
    project,
    conventions,
    workflows,
    suggestions,
  };
}

/**
 * Infer the purpose of a key file from its name/path.
 */
function inferKeyFilePurpose(filePath: string): string {
  const lower = filePath.toLowerCase();

  if (lower === 'readme.md' || lower === 'readme') return 'Project documentation';
  if (lower === 'changelog.md') return 'Change log';
  if (lower === 'contributing.md') return 'Contribution guidelines';
  if (lower === 'dockerfile') return 'Docker container definition';
  if (lower.includes('docker-compose')) return 'Docker Compose services';
  if (lower.includes('.env.example') || lower.includes('.env.local.example'))
    return 'Environment variable template';
  if (lower.includes('prisma/schema.prisma')) return 'Prisma database schema';
  if (lower.includes('drizzle.config')) return 'Drizzle ORM configuration';
  if (lower.includes('tailwind.config')) return 'Tailwind CSS configuration';
  if (lower.includes('next.config')) return 'Next.js configuration';
  if (lower.includes('vite.config')) return 'Vite configuration';
  if (lower.includes('vitest.config')) return 'Vitest test configuration';
  if (lower.includes('jest.config')) return 'Jest test configuration';
  if (lower.includes('playwright.config')) return 'Playwright E2E test configuration';
  if (lower.includes('cypress.config')) return 'Cypress E2E test configuration';
  if (lower.includes('eslint')) return 'ESLint linting configuration';
  if (lower.includes('prettier')) return 'Prettier formatting configuration';
  if (lower === 'tsconfig.json') return 'TypeScript configuration';
  if (lower === 'jsconfig.json') return 'JavaScript project configuration';
  if (lower.includes('turbo.json')) return 'Turborepo configuration';
  if (lower.includes('pnpm-workspace')) return 'pnpm workspace configuration';
  if (lower === 'makefile') return 'Build automation';
  if (lower === 'procfile') return 'Heroku process definition';
  if (lower.includes('vercel.json')) return 'Vercel deployment configuration';
  if (lower.includes('netlify.toml')) return 'Netlify deployment configuration';
  if (lower.includes('fly.toml')) return 'Fly.io deployment configuration';
  if (lower.includes('serverless')) return 'Serverless Framework configuration';
  if (lower.includes('wrangler')) return 'Cloudflare Workers configuration';
  if (lower.includes('.github/workflows')) return 'GitHub Actions workflow';
  if (lower === 'cargo.toml') return 'Rust project manifest';
  if (lower === 'go.mod') return 'Go module definition';
  if (lower === 'pyproject.toml') return 'Python project configuration';
  if (lower === 'gemfile') return 'Ruby gem dependencies';
  if (lower === 'composer.json') return 'PHP Composer dependencies';

  return 'Project configuration';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Re-export types for convenience
export type { PackageJsonScanResult } from './package-json.js';
export type { TsConfigScanResult } from './tsconfig.js';
export type { FileStructureScanResult } from './file-structure.js';
export type { GitHistoryScanResult } from './git-history.js';
export type { ExistingRulesScanResult, ExistingRuleFile } from './existing-rules.js';
export type { DependencyGraphScanResult } from './dependency-graph.js';

// Re-export individual scanners for direct use
export { scanPackageJson } from './package-json.js';
export { scanTsConfig } from './tsconfig.js';
export { scanFileStructure } from './file-structure.js';
export { scanGitHistory } from './git-history.js';
export { scanExistingRules } from './existing-rules.js';
export { scanDependencyGraph } from './dependency-graph.js';
