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

  describe('secret patterns', () => {
    // Fixtures are assembled from fragments so this test file never contains a complete
    // secret-looking literal that the repository scan would (correctly) flag.
    const fixture = (...parts: string[]): string => parts.join('');
    const ruleIdsFor = (line: string): string[] =>
      scanContentForSecrets('src/config.ts', line).map((f) => f.ruleId);

    it.each([
      ['OpenAI project key', fixture('const OPENAI_API_KEY = "sk-', 'proj-abcdefghijklmnopqrstuvwx";'), 'SEC-008'],
      ['Stripe live key', fixture('const stripeSecretKey = "sk_', 'live_abcdefghijklmnopqrstuvwx";'), 'SEC-009'],
      ['Stripe restricted key', fixture('const k = "rk_', 'live_abcdefghijklmnopqrstuvwx";'), 'SEC-009'],
      ['DB password env literal', fixture('DB_PASSWORD="abcdefgh', '12345678!"'), 'SEC-007'],
      ['camelCase password literal', fixture('const password = "Sup3rS', '3cret!Pass#2024";'), 'SEC-007'],
      ['AWS secret access key', fixture('AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG', '/bPxRfiCYEXAMPLEKEY'), 'SEC-010'],
      [
        'Authorization Bearer JWT',
        fixture('headers.Authorization = "Bearer eyJhb', 'GciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";'),
        'SEC-011',
      ],
      ['Bearer header without JWT shape', fixture('Authorization: Bearer abcdef', '1234567890abcdef1234'), 'SEC-011'],
    ])('detects %s', (_label, line, expectedRule) => {
      expect(ruleIdsFor(line)).toContain(expectedRule);
    });

    it.each([
      'const password = process.env.DB_PASSWORD;',
      'const apiKey: string = "";',
      'const config = { apiKey: "" };',
      'const apiKey = "<your-key>";',
      'DB_PASSWORD="${DB_PASSWORD}"',
      'const secret = `${prefix}-${suffix}`;',
      'const tokenType = "bearer";',
      'const password = "password";',
      'headers.Authorization = `Bearer ${token}`;',
      'const label = "Bearer authentication";',
      'export const PORT = 3000;',
    ])('does not flag benign line: %s', (line) => {
      expect(ruleIdsFor(line)).toEqual([]);
    });

    it('honours the secret-scan:ignore marker', () => {
      const line = fixture('const k = "sk-', 'proj-abcdefghijklmnopqrstuvwx"; // secret-scan:ignore');
      expect(ruleIdsFor(line)).toEqual([]);
    });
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
