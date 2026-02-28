import { simpleGit, type SimpleGit, type LogResult } from 'simple-git';

export interface CommitInfo {
  hash: string;
  date: string;
  message: string;
  author: string;
}

/**
 * Check if a directory is inside a Git repository.
 */
export async function isGitRepo(dir: string): Promise<boolean> {
  try {
    const git: SimpleGit = simpleGit(dir);
    return await git.checkIsRepo();
  } catch {
    return false;
  }
}

/**
 * Get the root directory of the Git repository containing `dir`.
 * Returns null if not in a Git repo.
 */
export async function getRepoRoot(dir: string): Promise<string | null> {
  try {
    const git: SimpleGit = simpleGit(dir);
    const isRepo = await git.checkIsRepo();
    if (!isRepo) return null;
    const root = await git.revparse(['--show-toplevel']);
    return root.trim();
  } catch {
    return null;
  }
}

/**
 * Get the remote origin URL for the repository at `dir`.
 * Returns null if not available.
 */
export async function getRemoteUrl(dir: string): Promise<string | null> {
  try {
    const git: SimpleGit = simpleGit(dir);
    const remotes = await git.getRemotes(true);
    const origin = remotes.find((r) => r.name === 'origin');
    return origin?.refs?.fetch ?? null;
  } catch {
    return null;
  }
}

/**
 * Get recent commits from the repository at `dir`.
 */
export async function getRecentCommits(dir: string, count: number): Promise<CommitInfo[]> {
  try {
    const git: SimpleGit = simpleGit(dir);
    const log: LogResult = await git.log({ maxCount: count });

    return log.all.map((entry) => ({
      hash: entry.hash,
      date: entry.date,
      message: entry.message,
      author: entry.author_name,
    }));
  } catch {
    return [];
  }
}
