import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { evaluateGate } from '../../scripts/workflow/gate.js';

const REPO_ROOT = process.cwd();

function setupTempCheckpoints(): { dir: string; planPath: string; reportPath: string; reviewPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-test-'));
  const schemasDir = path.join(dir, '.ai-workflow', 'schemas');
  fs.mkdirSync(schemasDir, { recursive: true });
  for (const file of [
    'implementation-plan.schema.json',
    'implementation-report.schema.json',
    'review-report.schema.json',
  ]) {
    fs.copyFileSync(
      path.join(REPO_ROOT, '.ai-workflow', 'schemas', file),
      path.join(schemasDir, file),
    );
  }

  const planPath = path.join(dir, 'plan.json');
  const reportPath = path.join(dir, 'report.json');
  const reviewPath = path.join(dir, 'review.json');

  fs.writeFileSync(
    planPath,
    JSON.stringify({
      task_id: 'sample',
      summary: 'Sample plan',
      requirements: ['Req 1'],
      acceptance_criteria: ['AC 1'],
      affected_files: ['src/app.ts'],
      implementation_steps: ['Step 1'],
      tests_to_add: ['tests/sample.test.ts'],
      risks: [],
      status: 'ready',
    }),
  );

  fs.writeFileSync(
    reportPath,
    JSON.stringify({
      task_id: 'sample',
      status: 'completed',
      changed_files: ['src/app.ts'],
      tests_added: ['tests/sample.test.ts'],
      commands_executed: ['npm test'],
      test_results: ['passed'],
      known_limitations: [],
      follow_up_required: [],
    }),
  );

  fs.writeFileSync(
    reviewPath,
    JSON.stringify({
      task_id: 'sample',
      decision: 'approved',
      requirements_check: [{ requirement: 'Req 1', result: 'pass', evidence: 'Verified' }],
      findings: [],
      tests_verified: ['npm test'],
      reason: 'All good',
    }),
  );

  return { dir, planPath, reportPath, reviewPath };
}

describe('gate', { timeout: 30000 }, () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('passes when plan, report, tests, and approved review all pass', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 0, output: 'All tests passed' }),
    });

    expect(result.passed).toBe(true);
    expect(result.failedGates).toEqual([]);
  });

  it('fails when npm test exits non-zero', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 1, output: 'FAIL tests/issues.api.test.ts' }),
    });

    expect(result.passed).toBe(false);
    expect(result.failedGates).toContain('Gate 2 (Implementation & Tests)');
  });

  it('fails when review decision is changes_requested', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);

    fs.writeFileSync(
      reviewPath,
      JSON.stringify({
        task_id: 'sample',
        decision: 'changes_requested',
        requirements_check: [{ requirement: 'Req 1', result: 'fail', evidence: 'Missing check' }],
        findings: [
          {
            severity: 'high',
            file: 'src/issues/validation.ts',
            description: 'Missing validation',
            suggested_fix: 'Validate query parameters',
          },
        ],
        tests_verified: ['npm test'],
        reason: 'Missing validation',
      }),
    );

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 0, output: 'ok' }),
    });

    expect(result.passed).toBe(false);
    expect(result.failedGates).toContain('Gate 3 (Review)');
  });

  it('fails closed when review file is missing', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);
    fs.unlinkSync(reviewPath);

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 0, output: 'ok' }),
    });

    expect(result.passed).toBe(false);
    expect(result.failedGates).toContain('Gate 3 (Review)');
  });

  function writeReview(reviewPath: string, overrides: Record<string, unknown>): void {
    fs.writeFileSync(
      reviewPath,
      JSON.stringify({
        task_id: 'sample',
        decision: 'approved',
        requirements_check: [{ requirement: 'Req 1', result: 'pass', evidence: 'Verified' }],
        findings: [],
        tests_verified: ['npm test'],
        reason: 'All good',
        ...overrides,
      }),
    );
  }

  it.each([
    ['fail', [{ requirement: 'Req 1', result: 'fail', evidence: 'Broken' }]],
    ['not_verified', [{ requirement: 'Req 1', result: 'not_verified', evidence: 'Not run' }]],
    ['empty', []],
  ])('fails an approved review whose requirements_check is %s', async (_label, checks) => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);
    writeReview(reviewPath, { requirements_check: checks });

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 0, output: 'ok' }),
    });

    expect(result.passed).toBe(false);
    expect(result.failedGates).toEqual(['Gate 3 (Review)']);
  });

  it('fails when a handoff belongs to a different task', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);
    writeReview(reviewPath, { task_id: 'other-task' });

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      runTests: async () => ({ exitCode: 0, output: 'ok' }),
    });

    expect(result.passed).toBe(false);
    expect(result.failedGates).toEqual(['Gate 3 (Review)']);
    expect(result.messages.join('\n')).toContain('task_id is "other-task"');
  });

  it('aborts a timed-out test run before retrying', async () => {
    const { dir, planPath, reportPath, reviewPath } = setupTempCheckpoints();
    tempDirs.push(dir);
    const abortedAttempts: number[] = [];
    let attempt = 0;

    const result = await evaluateGate({
      taskId: 'sample',
      rootDir: dir,
      planPath,
      reportPath,
      reviewPath,
      testTimeoutMs: 20,
      runTests: (signal) => {
        const current = ++attempt;
        signal.addEventListener('abort', () => abortedAttempts.push(current));
        return new Promise(() => {
          // hangs until the gate's timeout fires
        });
      },
    });

    expect(attempt).toBe(2);
    expect(abortedAttempts).toEqual([1, 2]);
    expect(result.passed).toBe(false);
    expect(result.failedGates).toEqual(['Gate 2 (Implementation & Tests)']);
  });
});
