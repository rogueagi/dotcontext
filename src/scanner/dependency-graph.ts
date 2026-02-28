import fg from 'fast-glob';
import { readFile } from 'node:fs/promises';
import { join, dirname, relative, resolve, extname } from 'node:path';

export interface DependencyGraphScanResult {
  /** Adjacency map: module path -> list of modules it imports */
  adjacency: Record<string, string[]>;
  /** Modules imported by the most other modules (hub modules) */
  hubModules: Array<{ module: string; importedByCount: number }>;
  /** Modules that import nothing internal (leaf modules) */
  leafModules: string[];
  /** Total number of internal modules scanned */
  totalModules: number;
  /** Total number of internal import edges */
  totalEdges: number;
  suggestions: string[];
}

// Regex patterns for import/require extraction
// Handles: import ... from 'path', import('path'), require('path'), export ... from 'path'
const IMPORT_PATTERNS = [
  // ES import: import X from './path'  or  import { X } from './path'
  /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
  // Dynamic import: import('./path')
  /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  // CommonJS require: require('./path')
  /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.mjs', '.cts', '.cjs'];

function isRelativeImport(importPath: string): boolean {
  return importPath.startsWith('./') || importPath.startsWith('../');
}

/**
 * Normalize an import path to a consistent module identifier.
 * Strips extensions and resolves relative paths.
 */
function normalizeModulePath(
  importPath: string,
  importerDir: string,
  projectRoot: string,
  existingFiles: Set<string>,
): string | null {
  if (!isRelativeImport(importPath)) {
    return null; // External dependency — skip
  }

  // Resolve the absolute path
  let resolved = resolve(importerDir, importPath);

  // Strip known extensions for comparison
  const ext = extname(resolved);
  if (SOURCE_EXTENSIONS.includes(ext) || ext === '.js') {
    resolved = resolved.slice(0, -ext.length);
  }

  // Try to find the actual file this resolves to
  const relativePath = relative(projectRoot, resolved);

  // Check if this maps to an existing file (with any source extension)
  for (const tryExt of ['', ...SOURCE_EXTENSIONS]) {
    const candidate = relativePath + tryExt;
    if (existingFiles.has(candidate)) {
      // Return without extension for cleaner graph
      const withoutExt = candidate.replace(/\.[^.]+$/, '');
      return withoutExt;
    }
  }

  // Also check for index files
  for (const tryExt of SOURCE_EXTENSIONS) {
    const indexCandidate = `${relativePath}/index${tryExt}`;
    if (existingFiles.has(indexCandidate)) {
      return `${relativePath}/index`;
    }
  }

  // Return the path as-is if we can't resolve it (might be a .js extension swap)
  return relativePath;
}

function extractImports(source: string): string[] {
  const imports: string[] = [];

  for (const pattern of IMPORT_PATTERNS) {
    // Reset regex lastIndex
    const regex = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null;

    while ((match = regex.exec(source)) !== null) {
      const importPath = match[1];
      if (importPath) {
        imports.push(importPath);
      }
    }
  }

  return imports;
}

export async function scanDependencyGraph(
  projectRoot: string,
): Promise<DependencyGraphScanResult> {
  const result: DependencyGraphScanResult = {
    adjacency: {},
    hubModules: [],
    leafModules: [],
    totalModules: 0,
    totalEdges: 0,
    suggestions: [],
  };

  // Find all source files in src/
  let sourceFiles: string[];
  try {
    sourceFiles = await fg('src/**/*.{ts,tsx,js,jsx,mts,mjs,cts,cjs}', {
      cwd: projectRoot,
      onlyFiles: true,
      ignore: [
        '**/node_modules/**',
        '**/*.d.ts',
        '**/*.test.*',
        '**/*.spec.*',
        '**/__tests__/**',
        '**/__mocks__/**',
      ],
    });
  } catch {
    result.suggestions.push('Could not scan source files for dependency analysis.');
    return result;
  }

  if (sourceFiles.length === 0) {
    // Try without src/ prefix
    try {
      sourceFiles = await fg('**/*.{ts,tsx,js,jsx,mts,mjs,cts,cjs}', {
        cwd: projectRoot,
        onlyFiles: true,
        ignore: [
          '**/node_modules/**',
          '**/dist/**',
          '**/build/**',
          '**/*.d.ts',
          '**/*.test.*',
          '**/*.spec.*',
          '**/__tests__/**',
          '**/__mocks__/**',
          '**/coverage/**',
        ],
      });
    } catch {
      result.suggestions.push('Could not scan source files for dependency analysis.');
      return result;
    }
  }

  if (sourceFiles.length === 0) {
    result.suggestions.push('No source files found for dependency graph analysis.');
    return result;
  }

  // Build a set of existing file paths for resolution
  const existingFiles = new Set(sourceFiles);

  // Parse imports from each file
  const adjacency: Record<string, string[]> = {};
  const importedByCount = new Map<string, number>();

  for (const file of sourceFiles) {
    const moduleKey = file.replace(/\.[^.]+$/, ''); // Strip extension
    adjacency[moduleKey] = [];

    let content: string;
    try {
      content = await readFile(join(projectRoot, file), 'utf-8');
    } catch {
      continue; // Skip unreadable files
    }

    const rawImports = extractImports(content);
    const fileDir = dirname(join(projectRoot, file));
    const resolvedImports = new Set<string>();

    for (const rawImport of rawImports) {
      const normalized = normalizeModulePath(rawImport, fileDir, projectRoot, existingFiles);
      if (normalized && normalized !== moduleKey) {
        resolvedImports.add(normalized);
      }
    }

    const importList = Array.from(resolvedImports);
    adjacency[moduleKey] = importList;

    // Track how many modules import each module
    for (const imported of importList) {
      importedByCount.set(imported, (importedByCount.get(imported) ?? 0) + 1);
    }
  }

  result.adjacency = adjacency;
  result.totalModules = Object.keys(adjacency).length;
  result.totalEdges = Object.values(adjacency).reduce(
    (sum, deps) => sum + deps.length,
    0,
  );

  // Identify hub modules (imported by many others)
  result.hubModules = Array.from(importedByCount.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .filter(([, count]) => count >= 2) // Only include if imported by at least 2 modules
    .map(([module, importedByCount]) => ({ module, importedByCount }));

  // Identify leaf modules (import nothing internal)
  result.leafModules = Object.entries(adjacency)
    .filter(([, deps]) => deps.length === 0)
    .map(([module]) => module)
    .sort();

  // Suggestions
  if (result.hubModules.length > 0) {
    const topHub = result.hubModules[0];
    result.suggestions.push(
      `"${topHub.module}" is the most imported module (${topHub.importedByCount} imports) — likely a key file.`,
    );
  }

  if (result.leafModules.length > 5) {
    result.suggestions.push(
      `${result.leafModules.length} leaf modules (no internal imports) found — these are likely utilities or constants.`,
    );
  }

  if (result.totalModules > 0 && result.totalEdges === 0) {
    result.suggestions.push(
      'No internal import relationships detected — modules may use external deps only.',
    );
  }

  return result;
}
