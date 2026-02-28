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
 * Split content into sections by headings.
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

export class CopilotParser extends BaseParser {
  name = 'copilot';
  filePatterns = ['.github/copilot-instructions.md'];

  parse(content: string): Partial<ContextData> {
    const result: Partial<ContextData> = {};
    const sections = splitSections(content);

    const codeStyleRules: Array<{ rule: string }> = [];
    const namingRules: Record<string, string> = {};
    const forbiddenRules: Array<{ pattern: string; use_instead: string }> = [];
    let stackData: Record<string, string> = {};
    let architectureOverview = '';
    let projectName = '';

    for (const section of sections) {
      const { heading, level, body } = section;

      // Extract project name from the first top-level heading
      if (!projectName && level === 1) {
        projectName = heading;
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
        ])
      ) {
        stackData = { ...stackData, ...parseKeyValueBullets(body) };
        continue;
      }

      // Forbidden / Never sections
      if (
        headingMatches(heading, [
          'forbidden',
          'never',
          "don't",
          'avoid',
          'anti-pattern',
        ])
      ) {
        const parsed = parseForbiddenBullets(body);
        if (parsed.length > 0) {
          forbiddenRules.push(...parsed);
        } else {
          const bullets = extractBullets(body);
          for (const b of bullets) {
            forbiddenRules.push({ pattern: b, use_instead: 'see conventions' });
          }
        }
        continue;
      }

      // Naming sections
      if (headingMatches(heading, ['naming', 'name convention'])) {
        Object.assign(namingRules, parseKeyValueBullets(body));
        continue;
      }

      // Code style / Rules / Conventions
      if (
        headingMatches(heading, [
          'convention',
          'code style',
          'style',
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
        headingMatches(heading, ['architecture', 'design', 'overview', 'structure'])
      ) {
        const text = body.trim();
        if (text) {
          architectureOverview +=
            (architectureOverview ? '\n\n' : '') + text;
        }
        continue;
      }

      // If no heading matched and we have content, treat as general rules
      if (heading === '' && body.trim()) {
        const bullets = extractBullets(body);
        for (const b of bullets) {
          if (/^(?:never|don'?t|do not|avoid)\s/i.test(b)) {
            const parsed = parseForbiddenBullets(`- ${b}`);
            forbiddenRules.push(...parsed);
          } else {
            codeStyleRules.push({ rule: b });
          }
        }
      }
    }

    // Build project data
    const projectData: ContextData['project'] = {
      name: projectName || 'Untitled Project',
    };
    if (Object.keys(stackData).length > 0) {
      projectData.stack = stackData;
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

    return result;
  }
}
