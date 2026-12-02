import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  evaluateFiles,
  type RuleId,
  type RuleSeverity,
  type SourceInput,
} from './rules.js';

export interface DriftCommitSnapshot {
  commit: string;
  shortSha: string;
  date: string;
  author: string;
  subject: string;
  filesEvaluated: number;
  errors: number;
  warnings: number;
  totalViolations: number;
  newViolations: number;
  resolvedViolations: number;
}

export interface ViolationLineage {
  fingerprint: string;
  ruleId: RuleId;
  ruleName: string;
  severity: RuleSeverity;
  file: string;
  line: number;
  message: string;
  firstSeenCommit: string;
  firstSeenShort: string;
  firstSeenDate: string;
  firstSeenSubject: string;
  lastSeenCommit: string;
  lastSeenShort: string;
  stillPresent: boolean;
}

export interface DriftReport {
  generatedAt: string;
  branch: string;
  requestedLimit: number;
  commitsAnalyzed: number;
  timeline: DriftCommitSnapshot[];
  violations: ViolationLineage[];
  activeViolationCount: number;
  resolvedViolationCount: number;
}

export interface DriftOptions {
  rootDir?: string;
  branch?: string;
  limit?: number;
}

function runGit(args: string[], rootDir: string): string {
  return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' });
}

function refExists(ref: string, rootDir: string): boolean {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', ref], {
      cwd: rootDir,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the target branch for drift analysis (prefers `main`, falls back to `master`, then `HEAD`).
 */
export function resolveDefaultBranch(rootDir: string, requested?: string): string {
  if (requested) {
    if (!refExists(requested, rootDir)) {
      throw new Error(`Branch or ref "${requested}" does not exist.`);
    }
    return requested;
  }
  for (const candidate of ['main', 'origin/main', 'master', 'origin/master', 'HEAD']) {
    if (refExists(candidate, rootDir)) {
      return candidate;
    }
  }
  throw new Error('Could not resolve a git branch or HEAD for drift analysis.');
}

/**
 * Evaluates architecture rules across the last N commits on `branch` (read-only)
 * and records when each violation first appeared and whether it is still present.
 */
export function analyzeDrift(options: DriftOptions = {}): DriftReport {
  const rootDir = options.rootDir ?? process.cwd();
  const limit = Math.max(1, options.limit ?? 10);
  const branch = resolveDefaultBranch(rootDir, options.branch);

  const shasOutput = runGit(
    ['rev-list', '--reverse', '-n', String(limit), branch],
    rootDir,
  );
  const shas = shasOutput
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const lineageMap = new Map<string, ViolationLineage>();
  const timeline: DriftCommitSnapshot[] = [];
  let prevFingerprints = new Set<string>();

  for (let idx = 0; idx < shas.length; idx++) {
    const sha = shas[idx] ?? '';
    const meta = runGit(
      ['show', '-s', '--format=%H%x00%h%x00%aI%x00%an%x00%s', sha],
      rootDir,
    );
    const [commit = sha, shortSha = sha.slice(0, 7), date = '', author = '', subject = ''] =
      meta.split('\0');

    const treeFilesRaw = runGit(['ls-tree', '-r', '--name-only', commit], rootDir);
    const tsFiles = treeFilesRaw
      .split(/\r?\n/)
      .map((f) => f.trim().replace(/\\/g, '/'))
      .filter((f) => /^(?:src|scripts|tests)\/.*\.ts$/.test(f) && !f.endsWith('.d.ts'))
      .sort();

    const sources: SourceInput[] = tsFiles.map((filePath) => ({
      path: filePath,
      content: runGit(['show', `${commit}:${filePath}`], rootDir),
    }));

    const report = evaluateFiles(sources);
    const currentFingerprints = new Set<string>();
    const occurrenceCounter = new Map<string, number>();

    for (const v of report.violations) {
      const baseKey = `${v.ruleId}::${v.file}::${v.message}`;
      const occ = (occurrenceCounter.get(baseKey) ?? 0) + 1;
      occurrenceCounter.set(baseKey, occ);
      const fingerprint = occ === 1 ? baseKey : `${baseKey}::#${occ}`;
      currentFingerprints.add(fingerprint);

      const existing = lineageMap.get(fingerprint);
      if (!existing) {
        lineageMap.set(fingerprint, {
          fingerprint,
          ruleId: v.ruleId,
          ruleName: v.ruleName,
          severity: v.severity,
          file: v.file,
          line: v.line,
          message: v.message,
          firstSeenCommit: commit,
          firstSeenShort: shortSha.trim(),
          firstSeenDate: date.trim(),
          firstSeenSubject: subject.trim(),
          lastSeenCommit: commit,
          lastSeenShort: shortSha.trim(),
          stillPresent: false,
        });
      } else {
        existing.line = v.line;
        existing.lastSeenCommit = commit;
        existing.lastSeenShort = shortSha.trim();
      }
    }

    let newViolations = 0;
    let resolvedViolations = 0;

    if (idx === 0) {
      newViolations = currentFingerprints.size;
    } else {
      for (const fp of currentFingerprints) {
        if (!prevFingerprints.has(fp)) newViolations += 1;
      }
      for (const fp of prevFingerprints) {
        if (!currentFingerprints.has(fp)) resolvedViolations += 1;
      }
    }

    timeline.push({
      commit: commit.trim(),
      shortSha: shortSha.trim(),
      date: date.trim(),
      author: author.trim(),
      subject: subject.trim(),
      filesEvaluated: sources.length,
      errors: report.summary.errorCount,
      warnings: report.summary.warningCount,
      totalViolations: report.violations.length,
      newViolations,
      resolvedViolations,
    });

    if (idx === shas.length - 1) {
      for (const fp of currentFingerprints) {
        const entry = lineageMap.get(fp);
        if (entry) {
          entry.stillPresent = true;
        }
      }
    }

    prevFingerprints = currentFingerprints;
  }

  const violations = Array.from(lineageMap.values());
  const activeViolationCount = violations.filter((v) => v.stillPresent).length;
  const resolvedViolationCount = violations.filter((v) => !v.stillPresent).length;

  return {
    generatedAt: new Date().toISOString(),
    branch,
    requestedLimit: limit,
    commitsAnalyzed: timeline.length,
    timeline,
    violations,
    activeViolationCount,
    resolvedViolationCount,
  };
}

/**
 * Formats a DriftReport as Markdown.
 */
export function formatDriftMarkdown(report: DriftReport): string {
  const lines: string[] = [
    '# Architecture Compliance Drift Report',
    '',
    `- **Generated:** ${report.generatedAt}`,
    `- **Branch Analyzed:** \`${report.branch}\``,
    `- **Commits Analyzed:** ${report.commitsAnalyzed} (requested last ${report.requestedLimit})`,
    `- **Active Violations:** ${report.activeViolationCount}`,
    `- **Resolved Violations in Window:** ${report.resolvedViolationCount}`,
    '',
    '## Commit History Trend (Oldest -> Newest)',
    '',
    '| Commit | Date | Subject | Files | Errors | Warnings | New | Resolved |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const snap of report.timeline) {
    const shortDate = snap.date.slice(0, 10);
    lines.push(
      `| \`${snap.shortSha}\` | ${shortDate} | ${snap.subject} | ${snap.filesEvaluated} | ${snap.errors} | ${snap.warnings} | ${snap.newViolations} | ${snap.resolvedViolations} |`,
    );
  }

  lines.push('', '## Violation First-Appearance Lineage', '');
  if (report.violations.length === 0) {
    lines.push('No violations observed across the analyzed commit window.');
  } else {
    lines.push(
      '| Rule | Severity | Location | First Seen | Last Seen | Status | Details |',
      '| --- | --- | --- | --- | --- | --- | --- |',
    );
    for (const v of report.violations) {
      const status = v.stillPresent ? 'ACTIVE' : 'RESOLVED';
      lines.push(
        `| ${v.ruleId} (\`${v.ruleName}\`) | ${v.severity.toUpperCase()} | \`${v.file}:${v.line}\` | \`${v.firstSeenShort}\` (${v.firstSeenDate.slice(0, 10)}) | \`${v.lastSeenShort}\` | ${status} | ${v.message} |`,
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

function parseArgs(argv: string[]): { branch?: string; limit: number; outDir: string | null } {
  let branch: string | undefined;
  let limit = 10;
  let outDir: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--branch' && argv[i + 1]) {
      branch = argv[++i];
    } else if (arg === '--limit' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed > 0) {
        limit = Math.floor(parsed);
      }
    } else if (arg === '--out-dir' && argv[i + 1]) {
      outDir = argv[++i] ?? null;
    }
  }

  return { ...(branch ? { branch } : {}), limit, outDir };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const report = analyzeDrift({
    ...(options.branch ? { branch: options.branch } : {}),
    limit: options.limit,
  });

  console.log(
    `[DRIFT DETECTION] Branch=${report.branch} | Commits=${report.commitsAnalyzed} | Active=${report.activeViolationCount} | Resolved=${report.resolvedViolationCount}`,
  );
  for (const snap of report.timeline) {
    console.log(
      `  - ${snap.shortSha} (${snap.date.slice(0, 10)}) "${snap.subject}": errors=${snap.errors}, warnings=${snap.warnings}, new=${snap.newViolations}, resolved=${snap.resolvedViolations}`,
    );
  }
  for (const v of report.violations) {
    console.log(
      `    [${v.stillPresent ? 'ACTIVE' : 'RESOLVED'}] ${v.ruleId} ${v.file}:${v.line} first seen in ${v.firstSeenShort} ("${v.firstSeenSubject}")`,
    );
  }

  if (options.outDir) {
    const outDirAbs = path.resolve(process.cwd(), options.outDir);
    fs.mkdirSync(outDirAbs, { recursive: true });
    const jsonPath = path.join(outDirAbs, 'drift-report.json');
    const mdPath = path.join(outDirAbs, 'drift-report.md');
    fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    fs.writeFileSync(mdPath, formatDriftMarkdown(report), 'utf8');
    console.log(
      `Drift reports written to ${path.relative(process.cwd(), jsonPath)} and ${path.relative(process.cwd(), mdPath)}`,
    );
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
