import { describe, expect, it } from 'vitest';
import { scanContentForSecrets, scanRepositorySecrets } from '../../scripts/adlc/secret-scan.js';
import { analyzeStaticContent, runStaticAnalysis } from '../../scripts/adlc/static-analysis.js';

describe('Secret scanner and deterministic static analysis', () => {
  it('flags .env files and secret patterns while ignoring .env.example', () => {
    const envFindings = scanContentForSecrets('.env', 'PORT=3000\n');
    expect(envFindings.some((f) => f.ruleId === 'SEC-000')).toBe(true);

    const exampleFindings = scanContentForSecrets('.env.example', 'GITHUB_TOKEN=\n');
    expect(exampleFindings).toEqual([]);

    const fakeAws = `const key = "${'AKIA'}${'IOSFODNN7EXAMPLE'}";`; // secret-scan:ignore
    const awsFindings = scanContentForSecrets('src/config.ts', fakeAws);
    expect(awsFindings.some((f) => f.ruleId === 'SEC-002')).toBe(true);

    const cleanFindings = scanContentForSecrets('src/clean.ts', 'export const PORT = 3000;\n');
    expect(cleanFindings).toEqual([]);
  });

  it('passes secret scan across the current repository', () => {
    const report = scanRepositorySecrets();
    expect(report.passed).toBe(true);
    expect(report.filesScanned).toBeGreaterThan(0);
    expect(report.findings).toEqual([]);
  });

  it('flags SA-001 through SA-005 violations via TypeScript Compiler API', () => {
    const badCode = [
      'import { execSync } from "node:child_process";',
      'export function bad(input: any): void {',
      '  eval(input);',
      '  execSync(`echo ${input}`);',
      '  try {',
      '    console.log("debug");',
      '  } catch {',
      '  }',
      '}',
    ].join('\n');

    const findings = analyzeStaticContent('src/issues/bad.ts', badCode);
    const ruleIds = new Set(findings.map((f) => f.ruleId));
    expect(ruleIds.has('SA-001')).toBe(true);
    expect(ruleIds.has('SA-002')).toBe(true);
    expect(ruleIds.has('SA-003')).toBe(true);
    expect(ruleIds.has('SA-004')).toBe(true);
    expect(ruleIds.has('SA-005')).toBe(true);
  });

  it('passes static analysis on clean repository source files', () => {
    const report = runStaticAnalysis();
    expect(report.passed).toBe(true);
    expect(report.errorCount).toBe(0);
  });
});
