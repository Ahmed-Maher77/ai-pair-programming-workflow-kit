import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateHandoffFile } from './validate-handoff.js';
import { withTimeout } from './with-timeout.js';

export interface GateCheckResult {
  passed: boolean;
  failedGates: string[];
  messages: string[];
}

export interface GateOptions {
  taskId: string;
  rootDir?: string;
  planPath?: string;
  reportPath?: string;
  reviewPath?: string;
  testTimeoutMs?: number;
  runTests?: (signal: AbortSignal) => Promise<{ exitCode: number; output: string }>;
}

const DEFAULT_TEST_TIMEOUT_MS = 240_000;

/**
 * Executes `npm test` in rootDir and resolves with exit code and combined output.
 * When `signal` aborts (attempt timed out), the whole process tree is killed so a
 * retry never runs alongside an orphaned test run.
 */
export function runNpmTest(
  rootDir: string,
  signal?: AbortSignal,
): Promise<{ exitCode: number; output: string }> {
  return new Promise((resolve, reject) => {
    const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const child = spawn(command, ['test'], {
      cwd: rootDir,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    signal?.addEventListener(
      'abort',
      () => {
        if (child.exitCode !== null || child.pid === undefined) return;
        if (process.platform === 'win32') {
          // shell: true wraps npm in cmd.exe; /T kills the whole tree.
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          child.kill('SIGTERM');
        }
      },
      { once: true },
    );

    let output = '';
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      resolve({ exitCode: code ?? 1, output });
    });
  });
}

/**
 * Evaluates all fail-closed quality and review gates for a task.
 */
export async function evaluateGate(options: GateOptions): Promise<GateCheckResult> {
  const rootDir = options.rootDir ?? process.cwd();
  const planPath =
    options.planPath ?? `.ai-workflow/checkpoints/${options.taskId}.plan.json`;
  const reportPath =
    options.reportPath ?? `.ai-workflow/checkpoints/${options.taskId}.report.json`;
  const reviewPath =
    options.reviewPath ?? `.ai-workflow/checkpoints/${options.taskId}.review.json`;
  const timeoutMs = options.testTimeoutMs ?? DEFAULT_TEST_TIMEOUT_MS;
  const testRunner =
    options.runTests ?? ((signal: AbortSignal) => runNpmTest(rootDir, signal));

  const failedGates: string[] = [];
  const messages: string[] = [];

  // A handoff for a different task is not evidence for this one.
  const taskMismatch = (data: Record<string, unknown>): string | null =>
    data.task_id === options.taskId
      ? null
      : `task_id is "${String(data.task_id)}", expected "${options.taskId}".`;

  // Gate 1: Plan Approval
  const planResult = validateHandoffFile('plan', planPath, rootDir);
  const planMismatch = planResult.data ? taskMismatch(planResult.data) : null;
  if (!planResult.valid || !planResult.data) {
    failedGates.push('Gate 1 (Plan)');
    messages.push(`Gate 1 FAILED: Plan invalid or missing (${planResult.errors.join('; ')})`);
  } else if (planMismatch) {
    failedGates.push('Gate 1 (Plan)');
    messages.push(`Gate 1 FAILED: Plan ${planMismatch}`);
  } else if (planResult.data.status !== 'ready') {
    failedGates.push('Gate 1 (Plan)');
    messages.push(
      `Gate 1 FAILED: Plan status is "${String(planResult.data.status)}", expected "ready".`,
    );
  } else {
    messages.push(`Gate 1 PASSED: Plan valid and status is "ready".`);
  }

  // Gate 2: Implementation Validation + Automated Tests
  const reportResult = validateHandoffFile('report', reportPath, rootDir);
  const reportMismatch = reportResult.data ? taskMismatch(reportResult.data) : null;
  let gate2Failed = false;
  if (!reportResult.valid || !reportResult.data) {
    gate2Failed = true;
    messages.push(
      `Gate 2 FAILED: Implementation report invalid or missing (${reportResult.errors.join('; ')})`,
    );
  } else if (reportMismatch) {
    gate2Failed = true;
    messages.push(`Gate 2 FAILED: Implementation report ${reportMismatch}`);
  } else if (reportResult.data.status !== 'completed') {
    gate2Failed = true;
    messages.push(
      `Gate 2 FAILED: Implementation report status is "${String(reportResult.data.status)}", expected "completed".`,
    );
  }

  try {
    const testOutcome = await withTimeout(testRunner, timeoutMs, 1);
    if (testOutcome.exitCode !== 0) {
      gate2Failed = true;
      messages.push(`Gate 2 FAILED: npm test exited with code ${testOutcome.exitCode}.`);
      const tail = testOutcome.output.trim().split(/\r?\n/).slice(-15).join('\n');
      if (tail) {
        messages.push(`Test output tail:\n${tail}`);
      }
    } else if (!gate2Failed) {
      messages.push(`Gate 2 PASSED: Implementation report completed and npm test exited 0.`);
    }
  } catch (err) {
    gate2Failed = true;
    const msg = err instanceof Error ? err.message : String(err);
    messages.push(`Gate 2 FAILED: Test execution error (${msg}).`);
  }

  if (gate2Failed) {
    failedGates.push('Gate 2 (Implementation & Tests)');
  }

  // Gate 3: Code Review
  const reviewResult = validateHandoffFile('review', reviewPath, rootDir);
  if (!reviewResult.valid || !reviewResult.data) {
    failedGates.push('Gate 3 (Review)');
    messages.push(
      `Gate 3 FAILED: Review report invalid or missing (${reviewResult.errors.join('; ')})`,
    );
  } else {
    const decision = reviewResult.data.decision;
    const findings = Array.isArray(reviewResult.data.findings)
      ? (reviewResult.data.findings as Array<{ severity?: string; description?: string }>)
      : [];
    const blockingFindings = findings.filter(
      (f) => f.severity === 'critical' || f.severity === 'high',
    );
    const requirementsCheck = Array.isArray(reviewResult.data.requirements_check)
      ? (reviewResult.data.requirements_check as Array<{ requirement?: string; result?: string }>)
      : [];
    const unverified = requirementsCheck.filter((r) => r.result !== 'pass');
    const reviewMismatch = taskMismatch(reviewResult.data);

    if (reviewMismatch) {
      failedGates.push('Gate 3 (Review)');
      messages.push(`Gate 3 FAILED: Review ${reviewMismatch}`);
    } else if (decision !== 'approved') {
      failedGates.push('Gate 3 (Review)');
      messages.push(
        `Gate 3 FAILED: Review decision is "${String(decision)}", expected "approved".`,
      );
    } else if (blockingFindings.length > 0) {
      failedGates.push('Gate 3 (Review)');
      messages.push(
        `Gate 3 FAILED: ${blockingFindings.length} unresolved critical/high finding(s) present.`,
      );
    } else if (requirementsCheck.length === 0) {
      // Fail closed: an approval with no verified requirements is not evidence.
      failedGates.push('Gate 3 (Review)');
      messages.push('Gate 3 FAILED: Review approved but requirements_check is empty.');
    } else if (unverified.length > 0) {
      failedGates.push('Gate 3 (Review)');
      messages.push(
        `Gate 3 FAILED: ${unverified.length} requirement(s) not passed: ${unverified
          .map((r) => `"${String(r.requirement)}" (${String(r.result)})`)
          .join(', ')}.`,
      );
    } else {
      messages.push(`Gate 3 PASSED: Review approved with zero critical/high findings.`);
    }
  }

  return {
    passed: failedGates.length === 0,
    failedGates,
    messages,
  };
}

async function main(): Promise<void> {
  const [, , taskId] = process.argv;
  if (!taskId) {
    console.error('Usage: tsx scripts/workflow/gate.ts <task_id>');
    process.exit(1);
  }

  const result = await evaluateGate({ taskId });
  for (const msg of result.messages) {
    console.log(msg);
  }

  if (!result.passed) {
    console.error(`\n[GATE BLOCKED] Failed gates: ${result.failedGates.join(', ')}`);
    console.log('Human approval required before merge.');
    process.exit(1);
  }

  console.log(`\n[GATE PASSED] All workflow gates satisfied for "${taskId}".`);
  console.log('Human approval required before merge.');
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
