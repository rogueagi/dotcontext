import { simpleGit, type SimpleGit, type LogResult } from 'simple-git';

export interface GitHistoryScanResult {
  /** Top most-frequently modified files */
  hotFiles: Array<{ file: string; changeCount: number }>;
  /** Detected commit message conventions */
  commitConventions: string[];
  /** Branch naming patterns detected */
  branchPatterns: string[];
  /** Number of contributors */
  contributorCount: number;
  /** List of contributor names */
  contributors: string[];
  /** Total number of commits */
  totalCommits: number;
  /** Default branch name */
  defaultBranch?: string;
  suggestions: string[];
}

const CONVENTIONAL_PREFIXES = [
  'feat',
  'fix',
  'chore',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'revert',
];

const BRANCH_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^(feature|feat)\//, label: 'feature/<name>' },
  { pattern: /^(bugfix|fix|hotfix)\//, label: 'fix/<name>' },
  { pattern: /^(release)\//, label: 'release/<version>' },
  { pattern: /^(chore)\//, label: 'chore/<name>' },
  { pattern: /^[A-Z]+-\d+/, label: 'TICKET-123 (Jira-style)' },
  { pattern: /^[a-z]+-\d+/, label: 'ticket-123 (lowercase ticket)' },
  { pattern: /^(develop|dev|staging|main|master)$/, label: 'Standard branch names' },
];

export async function scanGitHistory(
  projectRoot: string,
): Promise<GitHistoryScanResult | null> {
  const git: SimpleGit = simpleGit(projectRoot);

  // Check if this is a git repo
  const isRepo = await git.checkIsRepo().catch(() => false);
  if (!isRepo) {
    return null;
  }

  const result: GitHistoryScanResult = {
    hotFiles: [],
    commitConventions: [],
    branchPatterns: [],
    contributorCount: 0,
    contributors: [],
    totalCommits: 0,
    suggestions: [],
  };

  // Get commit log (up to last 500 commits for analysis)
  let log: LogResult;
  try {
    log = await git.log({ maxCount: 500 });
  } catch {
    // Might fail on empty repos or other issues
    result.suggestions.push('Could not read git log — repository may be empty.');
    return result;
  }

  result.totalCommits = log.total;

  if (log.all.length === 0) {
    result.suggestions.push('Git repository has no commits yet.');
    return result;
  }

  // Analyze contributors
  const contributorSet = new Set<string>();
  for (const commit of log.all) {
    if (commit.author_name) {
      contributorSet.add(commit.author_name);
    }
  }
  result.contributors = Array.from(contributorSet).sort();
  result.contributorCount = result.contributors.length;

  // Analyze commit message conventions
  const conventionalCount = new Map<string, number>();
  let hasTicketNumbers = 0;
  let hasConventionalCommits = 0;
  let hasScopedConventional = 0;
  let hasEmojiCommits = 0;

  const emojiRegex = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  const ticketRegex = /[A-Z]+-\d+/;

  for (const commit of log.all) {
    const msg = commit.message.trim();

    // Check conventional commits
    for (const prefix of CONVENTIONAL_PREFIXES) {
      if (msg.startsWith(`${prefix}:`) || msg.startsWith(`${prefix}(`)) {
        hasConventionalCommits++;
        conventionalCount.set(prefix, (conventionalCount.get(prefix) ?? 0) + 1);
        if (msg.startsWith(`${prefix}(`)) {
          hasScopedConventional++;
        }
        break;
      }
    }

    // Check ticket numbers
    if (ticketRegex.test(msg)) {
      hasTicketNumbers++;
    }

    // Check emoji prefix
    if (emojiRegex.test(msg)) {
      hasEmojiCommits++;
    }
  }

  const commitCount = log.all.length;
  const threshold = commitCount * 0.3; // 30% threshold

  if (hasConventionalCommits > threshold) {
    result.commitConventions.push('Conventional Commits');
    if (hasScopedConventional > threshold * 0.5) {
      result.commitConventions.push('Scoped conventional commits (e.g., feat(ui): ...)');
    }
    // List most used types
    const topTypes = Array.from(conventionalCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([type]) => type);
    result.suggestions.push(`Most used commit types: ${topTypes.join(', ')}`);
  }

  if (hasTicketNumbers > threshold) {
    result.commitConventions.push('Ticket numbers in commits (e.g., PROJ-123)');
  }

  if (hasEmojiCommits > threshold) {
    result.commitConventions.push('Emoji-prefixed commits');
  }

  if (result.commitConventions.length === 0) {
    result.commitConventions.push('No consistent commit convention detected');
    result.suggestions.push(
      'Consider adopting Conventional Commits (https://www.conventionalcommits.org).',
    );
  }

  // Analyze frequently modified files (using --name-only on recent commits)
  try {
    const fileChangeCount = new Map<string, number>();

    // Use diffSummary between commits to count file changes
    // We'll use git log with --name-only to get changed files per commit
    const logWithFiles = await git.raw([
      'log',
      '--name-only',
      '--format=',
      '--max-count=200',
    ]);

    const files = logWithFiles
      .split('\n')
      .map((f) => f.trim())
      .filter((f) => f.length > 0);

    for (const file of files) {
      fileChangeCount.set(file, (fileChangeCount.get(file) ?? 0) + 1);
    }

    result.hotFiles = Array.from(fileChangeCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([file, changeCount]) => ({ file, changeCount }));
  } catch {
    result.suggestions.push('Could not analyze file change frequency.');
  }

  // Analyze branch naming patterns
  try {
    const branches = await git.branch(['-a']);
    const detectedPatterns = new Set<string>();

    for (const branchName of branches.all) {
      // Strip remote prefix
      const cleanName = branchName.replace(/^remotes\/origin\//, '');

      for (const { pattern, label } of BRANCH_PATTERNS) {
        if (pattern.test(cleanName)) {
          detectedPatterns.add(label);
        }
      }
    }

    result.branchPatterns = Array.from(detectedPatterns);

    // Detect default branch
    if (branches.all.includes('main') || branches.all.includes('remotes/origin/main')) {
      result.defaultBranch = 'main';
    } else if (
      branches.all.includes('master') ||
      branches.all.includes('remotes/origin/master')
    ) {
      result.defaultBranch = 'master';
    }
  } catch {
    result.suggestions.push('Could not analyze branch patterns.');
  }

  return result;
}
