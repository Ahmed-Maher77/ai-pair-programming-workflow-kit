import { describe, expect, it } from 'vitest';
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
    expect(result.errors.some((e) => e.includes('without any accompanying test files'))).toBe(true);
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
});
