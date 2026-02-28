import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { constants } from 'node:fs';

export interface TsConfigScanResult {
  strict: boolean;
  target?: string;
  module?: string;
  moduleResolution?: string;
  jsx?: string;
  paths?: Record<string, string[]>;
  rootDir?: string;
  outDir?: string;
  baseUrl?: string;
  experimentalDecorators?: boolean;
  suggestions: string[];
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Strip single-line (//) and multi-line comments from JSON-like text.
 * tsconfig.json supports comments (JSONC), but JSON.parse does not.
 */
function stripJsonComments(text: string): string {
  let result = '';
  let i = 0;
  let inString = false;
  let stringChar = '';

  while (i < text.length) {
    // Handle strings — don't strip inside them
    if (inString) {
      if (text[i] === '\\') {
        result += text[i] + (text[i + 1] ?? '');
        i += 2;
        continue;
      }
      if (text[i] === stringChar) {
        inString = false;
      }
      result += text[i];
      i++;
      continue;
    }

    // Check for string start
    if (text[i] === '"' || text[i] === "'") {
      inString = true;
      stringChar = text[i];
      result += text[i];
      i++;
      continue;
    }

    // Check for single-line comment
    if (text[i] === '/' && text[i + 1] === '/') {
      // Skip until end of line
      while (i < text.length && text[i] !== '\n') {
        i++;
      }
      continue;
    }

    // Check for multi-line comment
    if (text[i] === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        i++;
      }
      i += 2; // skip */
      continue;
    }

    result += text[i];
    i++;
  }

  return result;
}

// Remove trailing commas from JSON (allowed in JSONC but not JSON)
function stripTrailingCommas(text: string): string {
  return text.replace(/,\s*([\]}])/g, '$1');
}

function parseJsonc(text: string): unknown {
  const cleaned = stripTrailingCommas(stripJsonComments(text));
  return JSON.parse(cleaned);
}

export async function scanTsConfig(projectRoot: string): Promise<TsConfigScanResult | null> {
  // Try tsconfig.json, then jsconfig.json
  const candidates = ['tsconfig.json', 'jsconfig.json'];
  let configPath: string | null = null;

  for (const candidate of candidates) {
    const path = join(projectRoot, candidate);
    if (await fileExists(path)) {
      configPath = path;
      break;
    }
  }

  if (!configPath) {
    return null;
  }

  let config: Record<string, unknown>;
  try {
    const raw = await readFile(configPath, 'utf-8');
    config = parseJsonc(raw) as Record<string, unknown>;
  } catch {
    return {
      strict: false,
      suggestions: [`${configPath} exists but could not be parsed.`],
    };
  }

  const compilerOptions = (config.compilerOptions ?? {}) as Record<string, unknown>;

  const result: TsConfigScanResult = {
    strict: compilerOptions.strict === true,
    suggestions: [],
  };

  if (typeof compilerOptions.target === 'string') {
    result.target = compilerOptions.target;
  }

  if (typeof compilerOptions.module === 'string') {
    result.module = compilerOptions.module;
  }

  if (typeof compilerOptions.moduleResolution === 'string') {
    result.moduleResolution = compilerOptions.moduleResolution;
  }

  if (typeof compilerOptions.jsx === 'string') {
    result.jsx = compilerOptions.jsx;
  }

  if (compilerOptions.paths && typeof compilerOptions.paths === 'object') {
    result.paths = compilerOptions.paths as Record<string, string[]>;
  }

  if (typeof compilerOptions.rootDir === 'string') {
    result.rootDir = compilerOptions.rootDir;
  }

  if (typeof compilerOptions.outDir === 'string') {
    result.outDir = compilerOptions.outDir;
  }

  if (typeof compilerOptions.baseUrl === 'string') {
    result.baseUrl = compilerOptions.baseUrl;
  }

  if (compilerOptions.experimentalDecorators === true) {
    result.experimentalDecorators = true;
  }

  // Suggestions
  if (!result.strict) {
    result.suggestions.push(
      'TypeScript strict mode is disabled — consider enabling for better type safety.',
    );
  }

  if (result.paths && Object.keys(result.paths).length > 0) {
    result.suggestions.push(
      `Path aliases detected: ${Object.keys(result.paths).join(', ')} — document these in architecture.`,
    );
  }

  if (result.experimentalDecorators) {
    result.suggestions.push(
      'Experimental decorators enabled — likely using a decorator-based framework (NestJS, TypeORM).',
    );
  }

  return result;
}
