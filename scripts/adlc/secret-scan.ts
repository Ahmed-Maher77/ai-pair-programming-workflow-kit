import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface SecretFinding {
  ruleId: string;
  severity: 'critical' | 'high';
  file: string;
  line: number;
  description: string;
}

export interface SecretScanReport {
  passed: boolean;
  filesScanned: number;
  findings: SecretFinding[];
}

interface SecretPattern {
  ruleId: string;
  severity: 'critical' | 'high';
  regex: RegExp;
  description: string;
  /** Returns true when the match (capture group 1, else the full match) is a benign placeholder. */
  isFalsePositive?: (value: string) => boolean;
}

/** Values that are clearly templates, env lookups or documentation placeholders. */
const PLACEHOLDER_VALUE = /^[<{%$]|\$\{|process\.env|^\.{3}|your[-_ ]|example|changeme|placeholder|x{4,}|\*{3,}/i;

/** Generic literals must look like a real secret: contain a digit or a secret-style symbol. */
function isLowEntropyLiteral(value: string): boolean {
  return PLACEHOLDER_VALUE.test(value) || !/[0-9!@#$%^&*+/=]/.test(value);
}

const SECRET_PATTERNS: SecretPattern[] = [
  {
    ruleId: 'SEC-001',
    severity: 'critical',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
    description: 'Private key material detected.',
  },
  {
    ruleId: 'SEC-002',
    severity: 'critical',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
    description: 'AWS access key ID pattern detected.',
  },
  {
    ruleId: 'SEC-003',
    severity: 'critical',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9_]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/,
    description: 'GitHub personal access token pattern detected.',
  },
  {
    ruleId: 'SEC-004',
    severity: 'critical',
    regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
    description: 'Anthropic API key pattern detected.',
  },
  {
    ruleId: 'SEC-005',
    severity: 'critical',
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
    description: 'Google API key pattern detected.',
  },
  {
    ruleId: 'SEC-006',
    severity: 'critical',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
    description: 'Slack token pattern detected.',
  },
  {
    ruleId: 'SEC-007',
    severity: 'high',
    // Name may carry any prefix/suffix (OPENAI_API_KEY, dbPassword, stripeSecretKey, clientSecret).
    regex:
      /(?:api[_-]?key|secret(?:[_-]?key)?|client[_-]?secret|access[_-]?token|auth[_-]?token|private[_-]?key|token|passw(?:or)?d|pwd)[A-Za-z0-9_-]*['"]?\s*[:=]\s*['"`]([^'"`\s]{8,})['"`]/i,
    description: 'Hardcoded secret or credential literal detected.',
    isFalsePositive: isLowEntropyLiteral,
  },
  {
    ruleId: 'SEC-008',
    severity: 'critical',
    regex: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/,
    description: 'OpenAI API key pattern detected.',
  },
  {
    ruleId: 'SEC-009',
    severity: 'critical',
    regex: /\b(?:sk|rk)_live_[0-9A-Za-z]{16,}/,
    description: 'Stripe live secret or restricted key pattern detected.',
  },
  {
    ruleId: 'SEC-010',
    severity: 'critical',
    regex: /aws[_-]?secret[_-]?access[_-]?key['"]?\s*[:=]\s*['"]?[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i,
    description: 'AWS secret access key detected.',
  },
  {
    ruleId: 'SEC-011',
    severity: 'critical',
    regex:
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|\bBearer\s+(?=[A-Za-z0-9._~+/-]*[0-9.])[A-Za-z0-9._~+/-]{20,}/,
    description: 'JWT or Bearer authorization token detected.',
  },
];

const IGNORED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.webp',
  '.woff',
  '.woff2',
  '.ttf',
  '.db',
  '.sqlite',
]);

function shouldSkipFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  if (
    normalized.startsWith('node_modules/') ||
    normalized.startsWith('ui/node_modules/') ||
    normalized.startsWith('dist/') ||
    normalized.startsWith('.git/') ||
    normalized.startsWith('reports/') ||
    normalized === 'package-lock.json' ||
    normalized === 'ui/package-lock.json' ||
    normalized === '.env.example'
  ) {
    return true;
  }
  const ext = path.extname(normalized).toLowerCase();
  return IGNORED_EXTENSIONS.has(ext);
}

/**
 * Scans a single text file's content for secret patterns or committed `.env` files.
 */
export function scanContentForSecrets(filePath: string, content: string): SecretFinding[] {
  const normalized = filePath.replace(/\\/g, '/');
  const findings: SecretFinding[] = [];

  const baseName = path.posix.basename(normalized);
  if (baseName === '.env' || (baseName.startsWith('.env.') && baseName !== '.env.example')) {
    findings.push({
      ruleId: 'SEC-000',
      severity: 'critical',
      file: normalized,
      line: 1,
      description: `Environment secret file "${normalized}" must not be committed.`,
    });
  }

  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (line.includes('secret-scan:ignore')) {
      return;
    }
    for (const pattern of SECRET_PATTERNS) {
      const match = pattern.regex.exec(line);
      if (match && !pattern.isFalsePositive?.(match[1] ?? match[0])) {
        findings.push({
          ruleId: pattern.ruleId,
          severity: pattern.severity,
          file: normalized,
          line: index + 1,
          description: pattern.description,
        });
      }
    }
  });

  return findings;
}

function listCandidateFiles(rootDir: string): string[] {
  try {
    const tracked = execFileSync('git', ['ls-files', '-z'], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    const combined = `${tracked}\0${untracked}`
      .split('\0')
      .map((s) => s.trim().replace(/\\/g, '/'))
      .filter((s) => s.length > 0);
    return Array.from(new Set(combined)).sort();
  } catch {
    const collected: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (
          entry.name === 'node_modules' ||
          entry.name === '.git' ||
          entry.name === 'dist' ||
          entry.name === 'reports'
        ) {
          continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          collected.push(path.relative(rootDir, full).replace(/\\/g, '/'));
        }
      }
    };
    walk(rootDir);
    return collected.sort();
  }
}

/**
 * Scans repository files (or a specified subset) for leaked secrets or `.env` files.
 */
export function scanRepositorySecrets(
  rootDir = process.cwd(),
  onlyFiles?: string[],
): SecretScanReport {
  const candidates = onlyFiles ?? listCandidateFiles(rootDir);
  const findings: SecretFinding[] = [];
  let filesScanned = 0;

  for (const relPath of candidates) {
    const normalized = relPath.replace(/\\/g, '/');
    if (shouldSkipFile(normalized)) continue;
    const absPath = path.resolve(rootDir, normalized);
    if (!fs.existsSync(absPath)) continue;
    const stat = fs.statSync(absPath);
    if (!stat.isFile() || stat.size > 1_048_576) continue;

    const content = fs.readFileSync(absPath, 'utf8');
    filesScanned += 1;
    findings.push(...scanContentForSecrets(normalized, content));
  }

  return {
    passed: findings.length === 0,
    filesScanned,
    findings,
  };
}

function main(): void {
  const report = scanRepositorySecrets();
  console.log(
    `[SECRET SCAN] Scanned ${report.filesScanned} file(s); findings=${report.findings.length}`,
  );
  for (const finding of report.findings) {
    console.error(
      `  - [${finding.severity.toUpperCase()}] ${finding.ruleId} ${finding.file}:${finding.line} — ${finding.description}`,
    );
  }
  if (!report.passed) {
    process.exit(1);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
