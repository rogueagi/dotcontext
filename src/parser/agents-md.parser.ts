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
 */
function parseKeyFiles(
  section: string,
): Array<{ path: string; purpose: string }> {
  const results: Array<{ path: string; purpose: string }> = [];
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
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
 */
function parseCommands(section: string): Record<string, string> {
  const result: Record<string, string> = {};
  const bullets = extractBullets(section);

  for (const bullet of bullets) {
    const match1 = bullet.match(/^`([^`]+)`\s*[—–:\-]\s*(.+)/);
    if (match1) {
      result[match1[2].trim()] = match1[1].trim();
      continue;
    }
    const match2 = bullet.match(
      /^\*?\*?(\w[\w\s]*?)\*?\*?\s*[:：]\s*`([^`]+)`/,
    );
    if (match2) {
      result[match2[1].trim()] = match2[2].trim();
      continue;
    }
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

export class AgentsMdParser extends BaseParser {
  name = 'agents-md';
  filePatterns = ['AGENTS.md'];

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
    const workflows: Array<{ name: string; steps: string[] }> = [];
    let projectName = '';
    let projectDescription = '';
    const structureMap: Record<string, string> = {};

    for (const section of sections) {
      const { heading, level, body } = section;

      // Extract project name from the first top-level heading
      if (!projectName && level === 1) {
        projectName = heading;
        const firstLine = body.trim().split('\n')[0]?.trim();
        if (
          firstLine &&
          !firstLine.startsWith('-') &&
          !firstLine.startsWith('*') &&
          !firstLine.startsWith('#')
        ) {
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

      // Setup / Getting started — parse as commands
      if (
        headingMatches(heading, [
          'setup',
          'getting started',
          'installation',
          'install',
          'quickstart',
        ])
      ) {
        // Extract numbered steps as a workflow
        const stepLines = body
          .split('\n')
          .filter((line) => /^\s*\d+[.)]\s/.test(line))
          .map((line) => line.replace(/^\s*\d+[.)]\s+/, '').trim())
          .filter(Boolean);
        if (stepLines.length > 0) {
          workflows.push({ name: heading, steps: stepLines });
        }
        // Also extract command-style bullets
        Object.assign(commands, parseCommands(body));
        continue;
      }

      // Commands / Scripts sections
      if (headingMatches(heading, ['command', 'script', 'task', 'run'])) {
        Object.assign(commands, parseCommands(body));
        continue;
      }

      // Forbidden sections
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
        headingMatches(heading, [
          'architecture',
          'design',
          'system overview',
          'overview',
        ])
      ) {
        const text = body.trim();
        if (text) {
          architectureOverview +=
            (architectureOverview ? '\n\n' : '') + text;
        }
        continue;
      }

      // Project structure sections
      if (
        headingMatches(heading, [
          'project structure',
          'directory structure',
          'folder structure',
          'structure',
          'layout',
        ])
      ) {
        const kvs = parseKeyValueBullets(body);
        Object.assign(structureMap, kvs);
        // Also try to parse key files
        keyFiles.push(...parseKeyFiles(body));
        continue;
      }

      // Key files sections
      if (headingMatches(heading, ['key file', 'important file', 'file'])) {
        keyFiles.push(...parseKeyFiles(body));
        continue;
      }

      // Warnings / Learnings / Gotchas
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

      // Workflow sections
      if (headingMatches(heading, ['workflow', 'process', 'procedure'])) {
        const stepLines = body
          .split('\n')
          .filter((line) => /^\s*\d+[.)]\s/.test(line))
          .map((line) => line.replace(/^\s*\d+[.)]\s+/, '').trim())
          .filter(Boolean);
        if (stepLines.length > 0) {
          workflows.push({ name: heading, steps: stepLines });
        }
        // Also parse bullet items as commands if applicable
        Object.assign(commands, parseCommands(body));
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
    if (Object.keys(structureMap).length > 0) {
      projectData.structure = structureMap;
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
    if (workflows.length > 0 || Object.keys(commands).length > 0) {
      result.workflows = {};
      if (workflows.length > 0) {
        result.workflows.workflows = workflows;
      }
      if (Object.keys(commands).length > 0) {
        result.workflows.commands = commands;
      }
    }

    return result;
  }
}
