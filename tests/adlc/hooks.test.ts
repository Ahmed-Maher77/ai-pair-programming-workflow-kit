import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { installHooks } from '../../scripts/adlc/install-hooks.js';

const REPO_ROOT = process.cwd();
const REAL_HOOKS_DIR = path.join(REPO_ROOT, '.githooks').replace(/\\/g, '/');

const GOOD_MESSAGE = [
  'Add feature',
  '',
  'ADLC-Checklist: verified',
  'AI-Assisted: yes',
  'AI-Tool: antigravity',
  'Human-Reviewed-By: Ahmed Maher',
  '',
].join('\n');

const BAD_MESSAGE = ['Add feature', '', 'AI-Assisted: yes', 'AI-Tool: antigravity', ''].join('\n');

describe('ADLC local git hooks', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function git(cwd: string, args: string[]) {
    return spawnSync(
      'git',
      ['-c', 'user.name=Test User', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' },
    );
  }

  /**
   * Creates a temp git repo whose `core.hooksPath` points at this repository's real `.githooks`
   * directory. The hooks run `node --import tsx scripts/adlc/provenance.ts` relative to the
   * repo root, so the temp repo gets a copy of the script and a link to node_modules.
   */
  function createRepoUsingRealHooks(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-run-'));
    tempDirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    execFileSync('git', ['config', 'core.hooksPath', REAL_HOOKS_DIR], { cwd: dir });
    execFileSync('git', ['config', 'core.autocrlf', 'false'], { cwd: dir });
    fs.cpSync(path.join(REPO_ROOT, 'scripts', 'adlc'), path.join(dir, 'scripts', 'adlc'), {
      recursive: true,
    });
    fs.copyFileSync(path.join(REPO_ROOT, 'package.json'), path.join(dir, 'package.json'));
    fs.symlinkSync(path.join(REPO_ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
    fs.writeFileSync(path.join(dir, 'notes.md'), '# notes\n');
    git(dir, ['add', 'notes.md']);
    return dir;
  }

  it('runs the real .githooks/commit-msg and rejects a message missing ADLC trailers', () => {
    const dir = createRepoUsingRealHooks();

    const result = git(dir, ['commit', '-q', '-m', BAD_MESSAGE]);

    expect(result.status).not.toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain('PROVENANCE BLOCKED');
    const head = git(dir, ['rev-parse', '--verify', 'HEAD']);
    expect(head.status).not.toBe(0); // no commit was created
  }, 30000);

  it('runs the real .githooks/commit-msg and accepts a compliant message', () => {
    const dir = createRepoUsingRealHooks();

    const result = git(dir, ['commit', '-q', '-m', GOOD_MESSAGE]);

    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
    expect(git(dir, ['rev-parse', '--verify', 'HEAD']).status).toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain('PROVENANCE OK');
  }, 30000);

  it('installs hooks into the directory reported by git rev-parse --git-path hooks', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-gitpath-'));
    tempDirs.push(dir);
    execFileSync('git', ['init', '-q'], { cwd: dir });
    fs.cpSync(path.join(REPO_ROOT, '.githooks'), path.join(dir, '.githooks'), { recursive: true });

    const result = installHooks(dir);

    expect(result.warnings).toEqual([]);
    expect(fs.existsSync(path.join(dir, '.git', 'hooks', 'commit-msg'))).toBe(true);
    expect(path.resolve(result.hooksDir)).toBe(path.resolve(dir, '.git', 'hooks'));
  }, 30000);

  it('warns and installs into core.hooksPath when it is configured', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-hookspath-'));
    tempDirs.push(dir);
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['config', 'core.hooksPath', 'custom-hooks'], { cwd: dir });
    fs.cpSync(path.join(REPO_ROOT, '.githooks'), path.join(dir, '.githooks'), { recursive: true });

    const result = installHooks(dir);

    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('core.hooksPath');
    expect(path.resolve(result.hooksDir)).toBe(path.resolve(dir, 'custom-hooks'));
    expect(fs.existsSync(path.join(dir, 'custom-hooks', 'commit-msg'))).toBe(true);
    expect(fs.existsSync(path.join(dir, '.git', 'hooks', 'commit-msg'))).toBe(false);
  }, 30000);
});
