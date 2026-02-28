import { BaseParser } from './base.js';
import type { ContextData } from '../schema/context.schema.js';

/**
 * Extract bullet points from a text section.
 */
function extractBullets(section: string): string[] {
  return section
    .split('\n')
    .filter((line) => /^\s*[-*]\s/.test(line))
    .map((line) => line.replace(/^\s*[-*]\s+/, '').trim())
    .filter(Boolean);
}

/**
 * Parse "key: value" style bullet points into a Record.
 */
function parseKeyValueBullets(section: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of section.split('\n')) {
    const match = line.match(
      /^\s*[-*]\s+\*?\*?(\w[\w\s]*?)\*?\*?\s*[:：]\s*(.+)/,
    );
    if (match) {
      result[match[1].trim().toLowerCase()] = match[2].trim();
    }
  }
  return result;
}

/**
 * Parse "forbidden" style bullets.
 */
function parseForbiddenBullets(
  section: string,
): Array<{ pattern: string; use_instead: string }> {
  const results: Array<{ pattern: string; use_instead: string }> = [];
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    const match = bullet.match(
      /^(?:never|don'?t|do not|avoid)\s+(?:use\s+)?(.+?)(?:\s*[—–\-,;]\s*(?:use|prefer|instead use)\s+(.+?)(?:\s+instead)?|(?:\s+instead))$/i,
    );
    if (match) {
      results.push({
        pattern: match[1].trim().replace(/[.!]+$/, ''),
        use_instead: match[2]?.trim().replace(/[.!]+$/, '') || 'see conventions',
      });
    } else {
      const simpleMatch = bullet.match(
        /^(?:never|don'?t|do not|avoid)\s+(.+)/i,
      );
      if (simpleMatch) {
        results.push({
          pattern: simpleMatch[1].trim().replace(/[.!]+$/, ''),
          use_instead: 'see conventions',
        });
      }
    }
  }

  return results;
}

/**
 * Parse key files from a section body.
 * Handles formats like:
 *   - `src/index.ts` — Main entry point
 *   - `src/index.ts`: Main entry point
 *   - **src/index.ts**: Main entry point
 */
function parseKeyFiles(
  section: string,
): Array<{ path: string; purpose: string }> {
  const results: Array<{ path: string; purpose: string }> = [];
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    // Match: `path` — description  or  `path`: description  or  **path**: description
    const match = bullet.match(
      /^(?:`([^`]+)`|\*\*([^*]+)\*\*|(\S+))\s*[—–:\-]\s*(.+)/,
    );
    if (match) {
      const path = (match[1] || match[2] || match[3]).trim();
      const purpose = match[4].trim();
      results.push({ path, purpose });
    }
  }

  return results;
}

/**
 * Parse commands from a section body.
 * Handles formats like:
 *   - `npm run build` — Build the project
 *   - **build**: `npm run build`
 */
function parseCommands(section: string): Record<string, string> {
  const result: Record<string, string> = {};
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    // Match: `command` — description
    const match1 = bullet.match(/^`([^`]+)`\s*[—–:\-]\s*(.+)/);
    if (match1) {
      result[match1[2].trim()] = match1[1].trim();
      continue;
    }
    // Match: **name**: `command` or name: `command`
    const match2 = bullet.match(
      /^\*?\*?(\w[\w\s]*?)\*?\*?\s*[:：]\s*`([^`]+)`/,
    );
    if (match2) {
      result[match2[1].trim()] = match2[2].trim();
      continue;
    }
    // Match: name: command (no backticks)
    const match3 = bullet.match(
      /^\*?\*?(\w[\w\s]*?)\*?\*?\s*[:：]\s*(.+)/,
    );
    if (match3) {
      result[match3[1].trim()] = match3[2].trim();
    }
  }

  return result;
}

/**
 * Parse glossary terms from a section body.
 * Handles formats like:
 *   - **Term** — Definition
 *   - Term: Definition
 */
function parseGlossaryTerms(
  section: string,
): Array<{ term: string; definition: string }> {
  const results: Array<{ term: string; definition: string }> = [];
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    const match = bullet.match(
      /^\*?\*?([^*:—–]+?)\*?\*?\s*[—–:\-]\s*(.+)/,
    );
    if (match) {
      results.push({
        term: match[1].trim(),
        definition: match[2].trim(),
      });
    }
  }

  return results;
}

/**
 * Split content into sections by ## headings.
 */
function splitSections(
  content: string,
): Array<{ heading: string; level: number; body: string }> {
  const sections: Array<{ heading: string; level: number; body: string }> = [];
  const lines = content.split('\n');
  let currentHeading = '';
  let currentLevel = 0;
  let currentBody: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,4})\s+(.+)/);
    if (headingMatch) {
      if (currentHeading || currentBody.length > 0) {
        sections.push({
          heading: currentHeading,
          level: currentLevel,
          body: currentBody.join('\n'),
        });
      }
      currentLevel = headingMatch[1].length;
      currentHeading = headingMatch[2].trim();
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }

  if (currentHeading || currentBody.length > 0) {
    sections.push({
      heading: currentHeading,
      level: currentLevel,
      body: currentBody.join('\n'),
    });
  }

  return sections;
}

/**
 * Check if a heading matches any of the given keywords (case-insensitive).
 */
function headingMatches(heading: string, keywords: string[]): boolean {
  const lower = heading.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

export class ClaudeMdParser extends BaseParser {
  name = 'claude-md';
  filePatterns = ['CLAUDE.md'];

  parse(content: string): Partial<ContextData> {
    const result: Partial<ContextData> = {};
    const sections = splitSections(content);

    const codeStyleRules: Array<{ rule: string }> = [];
    const namingRules: Record<string, string> = {};
    const forbiddenRules: Array<{ pattern: string; use_instead: string }> = [];
    const learnings: Array<{
      id: string;
      title: string;
      description: string;
    }> = [];
    let stackData: Record<string, string> = {};
    let architectureOverview = '';
    const keyFiles: Array<{ path: string; purpose: string }> = [];
    const commands: Record<string, string> = {};
    const glossaryTerms: Array<{ term: string; definition: string }> = [];
    let projectName = '';
    let projectDescription = '';

    for (const section of sections) {
      const { heading, level, body } = section;

      // Extract project name from the first top-level heading
      if (!projectName && level === 1) {
        projectName = heading;
        // Check if the body has a description line right after the heading
        const firstLine = body.trim().split('\n')[0]?.trim();
        if (firstLine && !firstLine.startsWith('-') && !firstLine.startsWith('*') && !firstLine.startsWith('#')) {
          projectDescription = firstLine;
        }
        continue;
      }

      // Tech stack sections
      if (
        headingMatches(heading, [
          'tech stack',
          'technology',
          'stack',
          'dependencies',
          'tools',
          'tooling',
        ])
      ) {
        stackData = { ...stackData, ...parseKeyValueBullets(body) };
        continue;
      }

      // Forbidden / Never / Don't sections
      if (
        headingMatches(heading, [
          'forbidden',
          'never',
          "don't",
          'avoid',
          'anti-pattern',
          'anti pattern',
        ])
      ) {
        const parsed = parseForbiddenBullets(body);
        if (parsed.length > 0) {
          forbiddenRules.push(...parsed);
        } else {
          // If parseForbiddenBullets didn't find structured patterns,
          // treat all bullets as forbidden patterns
          const bullets = extractBullets(body);
          for (const b of bullets) {
            forbiddenRules.push({ pattern: b, use_instead: 'see conventions' });
          }
        }
        continue;
      }

      // Naming sections
      if (headingMatches(heading, ['naming', 'name convention', 'name style'])) {
        Object.assign(namingRules, parseKeyValueBullets(body));
        // Also grab plain bullets as rules
        const bullets = extractBullets(body);
        for (const b of bullets) {
          if (!b.includes(':')) {
            codeStyleRules.push({ rule: b });
          }
        }
        continue;
      }

      // Code style / Rules / Conventions sections
      if (
        headingMatches(heading, [
          'convention',
          'code style',
          'style guide',
          'rules',
          'guideline',
          'standard',
          'best practice',
          'principles',
          'patterns',
        ])
      ) {
        const bullets = extractBullets(body);
        for (const b of bullets) {
          if (/^(?:never|don'?t|do not|avoid)\s/i.test(b)) {
            const parsed = parseForbiddenBullets(`- ${b}`);
            if (parsed.length > 0) {
              forbiddenRules.push(...parsed);
            } else {
              codeStyleRules.push({ rule: b });
            }
          } else {
            codeStyleRules.push({ rule: b });
          }
        }
        continue;
      }

      // Architecture sections
      if (
        headingMatches(heading, [
          'architecture',
          'design',
          'system overview',
          'overview',
          'structure',
        ])
      ) {
        const text = body.trim();
        if (text) {
          architectureOverview +=
            (architectureOverview ? '\n\n' : '') + text;
        }
        continue;
      }

      // Key files sections
      if (
        headingMatches(heading, [
          'key file',
          'important file',
          'project file',
          'file structure',
          'directory',
        ])
      ) {
        keyFiles.push(...parseKeyFiles(body));
        continue;
      }

      // Commands sections
      if (headingMatches(heading, ['command', 'script', 'task', 'workflow'])) {
        Object.assign(commands, parseCommands(body));
        continue;
      }

      // Warnings / Learnings sections
      if (
        headingMatches(heading, [
          'warning',
          'learning',
          'gotcha',
          'caveat',
          'pitfall',
          'note',
          'important',
          'tip',
        ])
      ) {
        const bullets = extractBullets(body);
        for (const b of bullets) {
          learnings.push({
            id: `migrated-${learnings.length + 1}`,
            title: b.length > 80 ? b.substring(0, 77) + '...' : b,
            description: b,
          });
        }
        continue;
      }

      // Glossary sections
      if (headingMatches(heading, ['glossary', 'terminology', 'definitions'])) {
        glossaryTerms.push(...parseGlossaryTerms(body));
        continue;
      }
    }

    // Build project data
    const projectData: ContextData['project'] = {
      name: projectName || 'Untitled Project',
    };
    if (projectDescription) {
      projectData.description = projectDescription;
    }
    if (Object.keys(stackData).length > 0) {
      projectData.stack = stackData;
    }
    if (keyFiles.length > 0) {
      projectData.key_files = keyFiles;
    }
    result.project = projectData;

    // Build conventions data
    if (
      codeStyleRules.length > 0 ||
      Object.keys(namingRules).length > 0 ||
      forbiddenRules.length > 0
    ) {
      result.conventions = {};
      if (codeStyleRules.length > 0) {
        result.conventions.code_style = codeStyleRules;
      }
      if (Object.keys(namingRules).length > 0) {
        result.conventions.naming = namingRules;
      }
      if (forbiddenRules.length > 0) {
        result.conventions.forbidden = forbiddenRules;
      }
    }

    // Build architecture data
    if (architectureOverview) {
      result.architecture = { overview: architectureOverview };
    }

    // Build learnings data
    if (learnings.length > 0) {
      result.learnings = { learnings };
    }

    // Build workflows data
    if (Object.keys(commands).length > 0) {
      result.workflows = { commands };
    }

    // Build glossary data
    if (glossaryTerms.length > 0) {
      result.glossary = { terms: glossaryTerms };
    }

    return result;
  }
}
