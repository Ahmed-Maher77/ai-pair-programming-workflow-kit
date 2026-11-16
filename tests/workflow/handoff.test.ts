import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateHandoffData, validateHandoffFile } from '../../scripts/workflow/validate-handoff.js';

const ROOT_DIR = process.cwd();

describe('validate-handoff', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('accepts a valid ImplementationPlan', () => {
    const result = validateHandoffData(
      'plan',
      {
        task_id: 'demo-task',
        summary: 'Add issue filtering',
        requirements: ['Filter by status'],
        acceptance_criteria: ['GET /issues?status=open returns open issues'],
        affected_files: ['src/issues/routes.ts'],
        implementation_steps: ['Parse query params'],
        tests_to_add: ['tests/issues.api.test.ts'],
        risks: [],
        status: 'ready',
      },
      ROOT_DIR,
    );

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects a partial ImplementationPlan with missing required fields', () => {
    const result = validateHandoffData(
      'plan',
      {
        task_id: 'demo-task',
        summary: 'Partial plan',
      },
      ROOT_DIR,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((e) => e.includes('Missing required field'))).toBe(true);
  });

  it('rejects malformed JSON files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handoff-test-'));
    tempDirs.push(tmpDir);
    const badFile = path.join(tmpDir, 'bad-plan.json');
    fs.writeFileSync(badFile, '{ "task_id": "broken", ', 'utf8');

    const result = validateHandoffFile('plan', badFile, ROOT_DIR);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('Malformed JSON');
  });

  it('rejects unexpected extra fields on ReviewReport', () => {
    const result = validateHandoffData(
      'review',
      {
        task_id: 'demo-task',
        decision: 'approved',
        requirements_check: [],
        findings: [],
        tests_verified: ['npm test: 21 passed'],
        reason: 'Looks good',
        extra_field: 'not allowed',
      },
      ROOT_DIR,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Unexpected field "extra_field"'))).toBe(true);
  });
});
