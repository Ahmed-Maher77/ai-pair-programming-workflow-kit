import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HOOK_NAMES = ['commit-msg', 'post-commit'] as const;

export interface HookInstallResult {
  hooksDir: string;
  installed: string[];
}

/**
 * Installs tracked `.githooks/*` scripts into the repository's local `.git/hooks` directory
 * without altering git config.
 */
export function installHooks(rootDir = process.cwd()): HookInstallResult {
  const sourceDir = path.resolve(rootDir, '.githooks');
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Hooks source directory not found at ${sourceDir}`);
  }

  const gitDirRaw = execFileSync('git', ['rev-parse', '--git-dir'], {
    cwd: rootDir,
    encoding: 'utf8',
  }).trim();
  const gitDir = path.isAbsolute(gitDirRaw) ? gitDirRaw : path.resolve(rootDir, gitDirRaw);
  const hooksDir = path.join(gitDir, 'hooks');
  fs.mkdirSync(hooksDir, { recursive: true });

  const installed: string[] = [];

  for (const hookName of HOOK_NAMES) {
    const src = path.join(sourceDir, hookName);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing hook template: ${src}`);
    }
    const content = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
    const dest = path.join(hooksDir, hookName);
    fs.writeFileSync(dest, content, { encoding: 'utf8', mode: 0o755 });
    if (process.platform !== 'win32') {
      fs.chmodSync(dest, 0o755);
    }
    installed.push(dest);
  }

  return { hooksDir, installed };
}

function main(): void {
  const result = installHooks();
  console.log(`[HOOKS INSTALLED] Target directory: ${result.hooksDir}`);
  for (const file of result.installed) {
    console.log(`  - ${file}`);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
