import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateArchGate } from '../../scripts/adlc/arch-gate.js';

describe('ADLC architecture gate', () => {
  it('passes when AI-assisted production changes include Human-Reviewed-By and tests', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'aaaa1111aaaa1111',
          subject: 'Add sorting service and tests',
          message: [
            'Add sorting service and tests',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
            'Human-Reviewed-By: Ahmed Maher',
          ].join('\n'),
          filesChanged: ['src/issues/service.ts', 'tests/issues.api.test.ts'],
          fileContents: {
            'src/issues/service.ts': 'export const ok = true;\n',
            'tests/issues.api.test.ts': 'export const tested = true;\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.aiAssistedCommits).toBe(1);
    expect(result.testFilesChanged).toEqual(['tests/issues.api.test.ts']);
  });

  it('fails when an AI-assisted change has no Human-Reviewed-By trailer', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'bbbb2222bbbb2222',
          subject: 'Add endpoint without human review',
          message: [
            'Add endpoint without human review',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
          ].join('\n'),
          filesChanged: ['src/issues/routes.ts', 'tests/issues.api.test.ts'],
          fileContents: {
            'src/issues/routes.ts': 'export const r = 1;\n',
            'tests/issues.api.test.ts': 'export const t = 1;\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('Human-Reviewed-By'))).toBe(true);
  });

  it('fails when an AI-assisted production code change has no accompanying tests', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'cccc3333cccc3333',
          subject: 'Modify repository without tests',
          message: [
            'Modify repository without tests',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
            'Human-Reviewed-By: Ahmed Maher',
          ].join('\n'),
          filesChanged: ['src/issues/repository.ts'],
          fileContents: {
            'src/issues/repository.ts': 'export const repo = 1;\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('without changing a test file in the same commit'))).toBe(true);
  });

  it('passes when an AI-assisted change updates only documentation with human review', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'dddd4444dddd4444',
          subject: 'Update ADLC runbook',
          message: [
            'Update ADLC runbook',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
            'Human-Reviewed-By: Ahmed Maher',
          ].join('\n'),
          filesChanged: ['docs/adlc/runbook.md'],
          fileContents: {
            'docs/adlc/runbook.md': '# Runbook\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(true);
    expect(result.productionFilesChanged).toEqual([]);
  });

  it('passes when a non-AI commit modifies code with valid checklist trailer', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'eeee5555eeee5555',
          subject: 'Manual refactor of seed script',
          message: [
            'Manual refactor of seed script',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: no',
          ].join('\n'),
          filesChanged: ['scripts/seed.ts'],
          fileContents: {
            'scripts/seed.ts': 'export const seed = 1;\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(true);
    expect(result.aiAssistedCommits).toBe(0);
  });

  it('detects per-file @ai-provenance assisted=yes without review', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: 'ffff6666ffff6666',
          subject: 'Claim no AI in trailer but file marker has AI without review',
          message: [
            'Claim no AI in trailer',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: no',
          ].join('\n'),
          filesChanged: ['src/issues/service.ts', 'tests/issues.api.test.ts'],
          fileContents: {
            'src/issues/service.ts': '// @ai-provenance: assisted=yes tool=antigravity\nexport const a = 1;\n',
            'tests/issues.api.test.ts': 'export const b = 1;\n',
          },
        },
      ],
    });

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('@ai-provenance'))).toBe(true);
  });

  it('ignores @ai-provenance syntax examples inside docs and test files', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: '9999888877776666',
          subject: 'Document provenance markers and add unit tests',
          message: [
            'Document provenance markers and add unit tests',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
            'Human-Reviewed-By: Ahmed Maher',
          ].join('\n'),
          filesChanged: ['docs/adlc/provenance-convention.md', 'tests/adlc/provenance.test.ts'],
          fileContents: {
            'docs/adlc/provenance-convention.md': '- Example: `// @ai-provenance:`\n',
            'tests/adlc/provenance.test.ts':
              "const s = '// @ai-provenance: assisted=yes tool=todo';\n",
          },
        },
      ],
    });

    expect(result.passed).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('fails per commit when an unrelated commit touches a test file (no cross-commit bypass)', () => {
    const trailers = [
      'ADLC-Checklist: verified',
      'AI-Assisted: yes',
      'AI-Tool: antigravity',
      'Human-Reviewed-By: Ahmed Maher',
    ];
    const result = evaluateArchGate({
      commits: [
        {
          sha: '1111aaaa1111aaaa',
          subject: 'Change repository without tests',
          message: ['Change repository without tests', '', ...trailers].join('\n'),
          filesChanged: ['src/issues/repository.ts'],
          fileContents: { 'src/issues/repository.ts': 'export const repo = 2;\n' },
        },
        {
          sha: '2222bbbb2222bbbb',
          subject: 'Tidy an unrelated test',
          message: ['Tidy an unrelated test', '', ...trailers].join('\n'),
          filesChanged: ['tests/unrelated.test.ts'],
          fileContents: { 'tests/unrelated.test.ts': 'export const t = 1;\n' },
        },
      ],
    });

    expect(result.passed).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('1111aaa');
    expect(result.errors[0]).toContain('same commit');
  });

  it('accepts an AI-assisted production change with a documented Tests-Not-Needed reason', () => {
    const result = evaluateArchGate({
      commits: [
        {
          sha: '3333cccc3333cccc',
          subject: 'Rename internal constant',
          message: [
            'Rename internal constant',
            '',
            'ADLC-Checklist: verified',
            'AI-Assisted: yes',
            'AI-Tool: antigravity',
            'Human-Reviewed-By: Ahmed Maher',
            'Tests-Not-Needed: pure rename covered by existing typecheck, no behaviour change',
          ].join('\n'),
          filesChanged: ['src/issues/repository.ts'],
          fileContents: { 'src/issues/repository.ts': 'export const repo = 3;\n' },
        },
      ],
    });

    expect(result.passed).toBe(true);
    expect(result.warnings.some((w) => w.includes('Tests-Not-Needed'))).toBe(true);
  });

  it('rejects placeholder or empty Tests-Not-Needed reasons', () => {
    for (const reason of ['todo', 'n/a', '<reason>', 'short']) {
      const result = evaluateArchGate({
        commits: [
          {
            sha: '4444dddd4444dddd',
            subject: 'Change code',
            message: [
              'Change code',
              '',
              'ADLC-Checklist: verified',
              'AI-Assisted: yes',
              'AI-Tool: antigravity',
              'Human-Reviewed-By: Ahmed Maher',
              `Tests-Not-Needed: ${reason}`,
            ].join('\n'),
            filesChanged: ['src/issues/service.ts'],
            fileContents: { 'src/issues/service.ts': 'export const s = 1;\n' },
          },
        ],
      });
      expect(result.passed, `reason "${reason}" must not waive tests`).toBe(false);
    }
  });
});

describe('ADLC architecture gate against real git history', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function git(cwd: string, ...args: string[]): string {
    return execFileSync(
      'git',
      ['-c', 'user.name=Test User', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args],
      { cwd, encoding: 'utf8' },
    );
  }

  const GOOD_MESSAGE = [
    'Add feature with tests',
    '',
    'ADLC-Checklist: verified',
    'AI-Assisted: yes',
    'AI-Tool: antigravity',
    'Human-Reviewed-By: Ahmed Maher',
  ].join('\n');

  function createRepoWithMergeCommit(featureMessage: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arch-gate-merge-'));
    tempDirs.push(dir);
    git(dir, 'init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(dir, 'README.md'), '# base\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'Initial commit');

    git(dir, 'checkout', '-q', '-b', 'feature');
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'feature.ts'), 'export const feature = 1;\n');
    fs.writeFileSync(path.join(dir, 'tests', 'feature.test.ts'), 'export const t = 1;\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', featureMessage);

    // Simulate GitHub's synthetic pull_request merge commit: main moves on, then feature is merged
    // into it with an auto-generated message that carries no ADLC trailers.
    git(dir, 'checkout', '-q', 'main');
    fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), '# changes\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'Unrelated base change');
    git(dir, 'checkout', '-q', '-b', 'pr-merge');
    git(dir, 'merge', '-q', '--no-ff', '-m', 'Merge feature into main', 'feature');
    return dir;
  }

  it('skips merge commits in the range and passes when the real commits are valid', () => {
    const dir = createRepoWithMergeCommit(GOOD_MESSAGE);
    const parents = git(dir, 'rev-list', '--parents', '-n', '1', 'HEAD').trim().split(' ');
    expect(parents.length).toBe(3); // HEAD is a merge commit with two parents

    const result = evaluateArchGate({ rootDir: dir, base: 'main', head: 'HEAD' });

    expect(result.errors).toEqual([]);
    expect(result.passed).toBe(true);
    expect(result.commitsChecked).toBe(1);
  }, 30000);

  it('still fails when a real commit in the range is invalid even with a merge commit present', () => {
    const dir = createRepoWithMergeCommit('Add feature without trailers');

    const result = evaluateArchGate({ rootDir: dir, base: 'main', head: 'HEAD' });

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes('Add feature without trailers'))).toBe(true);
  }, 30000);
});
