import { join } from 'node:path';
import { BaseParser } from './base.js';
import { CursorRulesParser } from './cursorrules.parser.js';
import { ClaudeMdParser } from './claude-md.parser.js';
import { CopilotParser } from './copilot.parser.js';
import { AgentsMdParser } from './agents-md.parser.js';
import { readFile, fileExists } from '../utils/file-io.js';

/**
 * All registered parsers.
 */
const parsers: BaseParser[] = [
  new CursorRulesParser(),
  new ClaudeMdParser(),
  new CopilotParser(),
  new AgentsMdParser(),
];

/**
 * Returns all registered parsers.
 */
export function getParsers(): BaseParser[] {
  return parsers;
}

/**
 * Find a parser that matches the given filename.
 * Checks both exact file pattern match and basename match (for patterns with directories).
 */
export function getParserForFile(filename: string): BaseParser | null {
  for (const parser of parsers) {
    for (const pattern of parser.filePatterns) {
      if (filename === pattern || filename.endsWith(pattern)) {
        return parser;
      }
    }
  }
  return null;
}

/**
 * Detected rule file with its matched parser and file content.
 */
export interface DetectedRuleFile {
  path: string;
  parser: BaseParser;
  content: string;
}

/**
 * Scans a project root for known AI rule/context files.
 * Reads each found file and returns it paired with its matching parser.
 */
export async function detectExistingRuleFiles(
  projectRoot: string,
): Promise<DetectedRuleFile[]> {
  const found: DetectedRuleFile[] = [];

  for (const parser of parsers) {
    for (const pattern of parser.filePatterns) {
      const fullPath = join(projectRoot, pattern);
      if (await fileExists(fullPath)) {
        const content = await readFile(fullPath);
        found.push({ path: pattern, parser, content });
      }
    }
  }

  return found;
}
