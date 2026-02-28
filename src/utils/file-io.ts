import { readFile as fsReadFile, writeFile as fsWriteFile, mkdir, access } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

/**
 * Read and parse a YAML file.
 */
export async function readYamlFile(path: string): Promise<unknown> {
  const content = await fsReadFile(path, 'utf-8');
  return parseYaml(content);
}

/**
 * Serialize data to YAML and write to a file.
 * Creates parent directories if they don't exist.
 */
export async function writeYamlFile(path: string, data: unknown): Promise<void> {
  await ensureDir(dirname(path));
  const content = stringifyYaml(data, {
    indent: 2,
    lineWidth: 0,
    nullStr: '',
  });
  await fsWriteFile(path, content, 'utf-8');
}

/**
 * Read a text file and return its contents.
 */
export async function readFile(path: string): Promise<string> {
  return fsReadFile(path, 'utf-8');
}

/**
 * Write a text file.
 * Creates parent directories if they don't exist.
 */
export async function writeFile(path: string, content: string): Promise<void> {
  await ensureDir(dirname(path));
  await fsWriteFile(path, content, 'utf-8');
}

/**
 * Check if a file exists.
 */
export async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensure a directory exists, creating it recursively if needed.
 */
export async function ensureDir(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
}
