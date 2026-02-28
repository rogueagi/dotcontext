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
 * Parse "forbidden" style bullets: "Never use X — use Y instead" / "Don't use X, use Y"
 */
function parseForbiddenBullets(
  section: string,
): Array<{ pattern: string; use_instead: string }> {
  const results: Array<{ pattern: string; use_instead: string }> = [];
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    // Match patterns like:
    //   "Never use X — use Y instead"
    //   "Don't use X, use Y instead"
    //   "Avoid X; prefer Y"
    //   "Never X — Y"
    const match = bullet.match(
      /^(?:never|don'?t|do not|avoid)\s+(?:use\s+)?(.+?)(?:\s*[—–\-,;]\s*(?:use|prefer|instead use)\s+(.+?)(?:\s+instead)?|(?:\s+instead))$/i,
    );
    if (match) {
      results.push({
        pattern: match[1].trim().replace(/[.!]+$/, ''),
        use_instead: match[2]?.trim().replace(/[.!]+$/, '') || 'see conventions',
      });
    } else {
      // Fallback: treat the whole bullet as a forbidden pattern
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
 * Split content into sections by headings (# or ##).
 * Returns an array of { heading, body } objects.
 */
function splitSections(
  content: string,
): Array<{ heading: string; body: string }> {
  const sections: Array<{ heading: string; body: string }> = [];
  const lines = content.split('\n');
  let currentHeading = '';
  let currentBody: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      if (currentHeading || currentBody.length > 0) {
        sections.push({
          heading: currentHeading,
          body: currentBody.join('\n'),
        });
      }
      currentHeading = headingMatch[1].trim();
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }

  // Push the last section
  if (currentHeading || currentBody.length > 0) {
    sections.push({ heading: currentHeading, body: currentBody.join('\n') });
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

export class CursorRulesParser extends BaseParser {
  name = 'cursorrules';
  filePatterns = ['.cursorrules'];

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
    let projectName = '';

    for (const section of sections) {
      const { heading, body } = section;

      // Project name from first heading
      if (!projectName && heading) {
        // Only use if it looks like a project name (not a section heading like "Rules")
        const lower = heading.toLowerCase();
        if (
          !lower.includes('rule') &&
          !lower.includes('convention') &&
          !lower.includes('stack') &&
          !lower.includes('style') &&
          !lower.includes('architecture')
        ) {
          projectName = heading;
        }
      }

      // Tech stack sections
      if (
        headingMatches(heading, [
          'tech',
          'stack',
          'technology',
          'dependencies',
          'tools',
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
        forbiddenRules.push(...parseForbiddenBullets(body));
        // Also extract any remaining bullets as forbidden patterns
        const bullets = extractBullets(body);
        for (const b of bullets) {
          if (
            !forbiddenRules.some(
              (f) =>
                b.toLowerCase().includes(f.pattern.toLowerCase()),
            )
          ) {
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

      // Code style / Rules / Conventions sections
      if (
        headingMatches(heading, [
          'rule',
          'convention',
          'style',
          'guideline',
          'standard',
          'best practice',
          'principles',
        ])
      ) {
        const bullets = extractBullets(body);
        for (const b of bullets) {
          // Check if it's actually a forbidden pattern embedded in rules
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
          'system',
          'overview',
        ])
      ) {
        architectureOverview += (architectureOverview ? '\n\n' : '') + body.trim();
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
        ])
      ) {
        const bullets = extractBullets(body);
        bullets.forEach((b, i) => {
          learnings.push({
            id: `migrated-${learnings.length + 1}`,
            title: b.length > 80 ? b.substring(0, 77) + '...' : b,
            description: b,
          });
        });
        continue;
      }

      // Key files sections
      if (headingMatches(heading, ['key file', 'important file', 'file'])) {
        const kvs = parseKeyValueBullets(body);
        for (const [path, purpose] of Object.entries(kvs)) {
          keyFiles.push({ path, purpose });
        }
        continue;
      }

      // Commands sections
      if (headingMatches(heading, ['command', 'script', 'task'])) {
        const kvs = parseKeyValueBullets(body);
        Object.assign(commands, kvs);
        continue;
      }

      // If no heading matched, treat content bullets as general rules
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

    return result;
  }
}
