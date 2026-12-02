import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateDiffCompliance } from '../../scripts/compliance/check-diff.js';
import { generateDashboardHtml } from '../../scripts/compliance/dashboard.js';
import { analyzeDrift, formatDriftMarkdown } from '../../scripts/compliance/drift.js';
import { evaluateFiles } from '../../scripts/compliance/rules.js';

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
}

describe('Compliance diff checker, drift detection, and HTML dashboard', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('tracks when a violation first appeared and when it was resolved across commit history', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-test-'));
    tempDirs.push(dir);

    git(['init', '-b', 'main'], dir);
    fs.mkdirSync(path.join(dir, 'src/issues'), { recursive: true });

    // Commit 1: clean
    fs.writeFileSync(
      path.join(dir, 'src/issues/routes.ts'),
      "import { Router } from 'express';\nexport function r(): Router { return Router(); }\n",
    );
    git(['add', '.'], dir);
    git(['commit', '-m', 'Initial clean routes'], dir);
    const sha1 = git(['rev-parse', 'HEAD'], dir).trim();

    // Commit 2: introduces ARCH-001 violation
    fs.writeFileSync(
      path.join(dir, 'src/issues/routes.ts'),
      "import { Router } from 'express';\nimport { IssueRepository } from './repository.js';\nexport function r(): Router { return Router(); }\n",
    );
    git(['add', '.'], dir);
    git(['commit', '-m', 'Introduce repository import in routes'], dir);
    const sha2 = git(['rev-parse', 'HEAD'], dir).trim();

    // Commit 3: fixes violation
    fs.writeFileSync(
      path.join(dir, 'src/issues/routes.ts'),
      "import { Router } from 'express';\nexport function r(): Router { return Router(); }\n",
    );
    git(['add', '.'], dir);
    git(['commit', '-m', 'Remove repository import from routes'], dir);

    const drift = analyzeDrift({ rootDir: dir, branch: 'main', limit: 10 });
    expect(drift.commitsAnalyzed).toBe(3);
    expect(drift.timeline[0]?.commit).toBe(sha1);
    expect(drift.timeline[1]?.errors).toBe(1);
    expect(drift.timeline[1]?.newViolations).toBe(1);
    expect(drift.timeline[2]?.errors).toBe(0);
    expect(drift.timeline[2]?.resolvedViolations).toBe(1);
    expect(drift.activeViolationCount).toBe(0);
    expect(drift.resolvedViolationCount).toBe(1);
    expect(drift.violations[0]?.firstSeenCommit).toBe(sha2);
    expect(drift.violations[0]?.stillPresent).toBe(false);

    const md = formatDriftMarkdown(drift);
    expect(md).toContain('# Architecture Compliance Drift Report');
    expect(md).toContain(sha2.slice(0, 7));
  }, 30000);

  it('flags violations introduced on changed lines in git diff base...head', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-compliance-'));
    tempDirs.push(dir);

    git(['init', '-b', 'main'], dir);
    fs.mkdirSync(path.join(dir, 'src/issues'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src/issues/routes.ts'),
      "import { Router } from 'express';\nexport function r(): Router { return Router(); }\n",
    );
    git(['add', '.'], dir);
    git(['commit', '-m', 'Base commit'], dir);

    git(['checkout', '-b', 'feat/bad-diff'], dir);
    fs.writeFileSync(
      path.join(dir, 'src/issues/routes.ts'),
      "import { Router } from 'express';\nimport { IssueRepository } from './repository.js';\nexport function r(): Router { return Router(); }\n",
    );
    git(['add', '.'], dir);
    git(['commit', '-m', 'Add violating import'], dir);

    const diffResult = evaluateDiffCompliance({
      rootDir: dir,
      base: 'main',
      head: 'HEAD',
    });

    expect(diffResult.passed).toBe(false);
    expect(diffResult.errorCount).toBe(1);
    expect(diffResult.newLineViolations).toHaveLength(1);
    expect(diffResult.newLineViolations[0]?.ruleId).toBe('ARCH-001');
  }, 30000);

  it('generates self-contained HTML compliance dashboard and escapes untrusted strings', () => {
    const compliance = evaluateFiles([
      {
        path: 'src/issues/routes.ts',
        content: "import { Router } from 'express';\nexport const ok = Router;\n",
      },
    ]);

    const html = generateDashboardHtml({
      compliance,
      drift: {
        generatedAt: '2026-12-02T14:00:00.000Z',
        branch: 'main',
        requestedLimit: 10,
        commitsAnalyzed: 1,
        timeline: [
          {
            commit: '1111111111111111111111111111111111111111',
            shortSha: '1111111',
            date: '2026-12-02T14:00:00Z',
            author: 'Tester',
            subject: '<script>alert(1)</script>',
            filesEvaluated: 1,
            errors: 1,
            warnings: 0,
            totalViolations: 1,
            newViolations: 1,
            resolvedViolations: 0,
          },
        ],
        violations: [
          {
            fingerprint: 'ARCH-001::src/issues/routes.ts::test',
            ruleId: 'ARCH-001',
            ruleName: 'routes-thin',
            severity: 'error',
            file: 'src/issues/routes.ts',
            line: 2,
            message: 'Test violation',
            firstSeenCommit: '1111111111111111111111111111111111111111',
            firstSeenShort: '1111111',
            firstSeenDate: '2026-12-02T14:00:00Z',
            firstSeenSubject: '<script>alert(1)</script>',
            lastSeenCommit: '1111111111111111111111111111111111111111',
            lastSeenShort: '1111111',
            stillPresent: true,
          },
        ],
        activeViolationCount: 1,
        resolvedViolationCount: 0,
      },
    });

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<svg ');
    expect(html).toContain('ARCH-001');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  }, 30000);
});
