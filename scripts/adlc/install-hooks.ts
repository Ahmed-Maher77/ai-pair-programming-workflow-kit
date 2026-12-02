import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HOOK_NAMES = ['commit-msg', 'post-commit'] as const;

export interface HookInstallResult {
  hooksDir: string;
  installed: string[];
  warnings: string[];
}

function readHooksPathConfig(rootDir: string): string | null {
  try {
    const value = execFileSync('git', ['config', '--get', 'core.hooksPath'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return value.length > 0 ? value : null;
  } catch {
    return null; // git exits 1 when the key is unset
  }
}

/**
 * Installs tracked `.githooks/*` scripts into the hooks directory git actually uses for this
 * repository (`git rev-parse --git-path hooks`, which also resolves worktrees) without altering
 * git config. Warns when `core.hooksPath` is set, because it redirects where git looks for hooks.
 */
export function installHooks(rootDir = process.cwd()): HookInstallResult {
  const sourceDir = path.resolve(rootDir, '.githooks');
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Hooks source directory not found at ${sourceDir}`);
  }

  const hooksDirRaw = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], {
    cwd: rootDir,
    encoding: 'utf8',
  }).trim();
  const hooksDir = path.isAbsolute(hooksDirRaw) ? hooksDirRaw : path.resolve(rootDir, hooksDirRaw);
  const warnings: string[] = [];
  const configuredHooksPath = readHooksPathConfig(rootDir);
  if (configuredHooksPath !== null) {
    warnings.push(
      `core.hooksPath is set to "${configuredHooksPath}"; git runs hooks from ${hooksDir}, so hooks were installed there and any other hooks directory is ignored. Unset it (git config --unset core.hooksPath) if that is not intended.`,
    );
  }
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

  return { hooksDir, installed, warnings };
}

function main(): void {
  const result = installHooks();
  console.log(`[HOOKS INSTALLED] Target directory: ${result.hooksDir}`);
  for (const file of result.installed) {
    console.log(`  - ${file}`);
  }
  for (const warning of result.warnings) {
    console.warn(`[WARN] ${warning}`);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
