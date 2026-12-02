import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateDirectory, type RuleViolation } from './rules.js';

export interface DiffViolation extends RuleViolation {
  onChangedLine: boolean;
}

export interface DiffComplianceOptions {
  rootDir?: string;
  base?: string;
  head?: string;
  includeWorkingTree?: boolean;
  failOnNewWarnings?: boolean;
}

export interface DiffComplianceResult {
  passed: boolean;
  base: string;
  head: string;
  changedFiles: string[];
  evaluatedFiles: number;
  violations: DiffViolation[];
  newLineViolations: DiffViolation[];
  errorCount: number;
  warningCount: number;
}

/**
 * Parses unified diff (`git diff -U0`) output to map each file to its added/modified 1-based line numbers.
 */
export function parseDiffAddedLines(diffText: string): Map<string, Set<number>> {
  const result = new Map<string, Set<number>>();
  let currentFile: string | null = null;
  let currentLine = 0;

  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice(6).replace(/\\/g, '/');
      if (!result.has(currentFile)) {
        result.set(currentFile, new Set<number>());
      }
      continue;
    }
    if (line.startsWith('+++ /dev/null')) {
      currentFile = null;
      continue;
    }
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (hunkMatch?.[1]) {
      currentLine = Number(hunkMatch[1]);
      continue;
    }
    if (currentFile && line.startsWith('+') && !line.startsWith('+++')) {
      result.get(currentFile)?.add(currentLine);
      currentLine += 1;
    }
  }

  return result;
}

function runGit(args: string[], rootDir: string): string {
  return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' });
}

/**
 * Checks files changed in `git diff <base>...<head>` (and optionally uncommitted working-tree edits)
 * against all architecture policy-as-code rules.
 */
export function evaluateDiffCompliance(
  options: DiffComplianceOptions = {},
): DiffComplianceResult {
  const rootDir = options.rootDir ?? process.cwd();
  const base = options.base ?? 'master';
  const head = options.head ?? 'HEAD';

  const changedSet = new Set<string>();
  const addedLines = new Map<string, Set<number>>();

  const mergeAddedLines = (diffOutput: string): void => {
    const parsed = parseDiffAddedLines(diffOutput);
    for (const [file, lines] of parsed.entries()) {
      const target = addedLines.get(file) ?? new Set<number>();
      for (const ln of lines) {
        target.add(ln);
      }
      addedLines.set(file, target);
    }
  };

  const committedNames = runGit(
    ['diff', '--name-only', '--diff-filter=ACMR', `${base}...${head}`],
    rootDir,
  );
  for (const line of committedNames.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/\\/g, '/');
    if (trimmed) changedSet.add(trimmed);
  }
  mergeAddedLines(runGit(['diff', '-U0', `${base}...${head}`], rootDir));

  if (options.includeWorkingTree) {
    const workingNames = runGit(['diff', '--name-only', '--diff-filter=ACMR'], rootDir);
    for (const line of workingNames.split(/\r?\n/)) {
      const trimmed = line.trim().replace(/\\/g, '/');
      if (trimmed) changedSet.add(trimmed);
    }
    mergeAddedLines(runGit(['diff', '-U0'], rootDir));
  }

  const changedFiles = Array.from(changedSet).sort();
  const report = evaluateDirectory(rootDir, changedFiles);

  const violations: DiffViolation[] = report.violations.map((v) => ({
    ...v,
    onChangedLine: addedLines.get(v.file)?.has(v.line) ?? false,
  }));
  const newLineViolations = violations.filter((v) => v.onChangedLine);

  const errorCount = violations.filter((v) => v.severity === 'error').length;
  const warningCount = violations.filter((v) => v.severity === 'warning').length;
  const newLineWarnings = newLineViolations.filter((v) => v.severity === 'warning').length;

  const passed =
    errorCount === 0 && !(options.failOnNewWarnings && newLineWarnings > 0);

  return {
    passed,
    base,
    head,
    changedFiles,
    evaluatedFiles: report.summary.totalFilesChecked,
    violations,
    newLineViolations,
    errorCount,
    warningCount,
  };
}

function parseArgs(argv: string[]): DiffComplianceOptions {
  let base = 'master';
  let head = 'HEAD';
  let includeWorkingTree = false;
  let failOnNewWarnings = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) {
      base = argv[++i] ?? base;
    } else if (arg === '--head' && argv[i + 1]) {
      head = argv[++i] ?? head;
    } else if (arg === '--include-working-tree') {
      includeWorkingTree = true;
    } else if (arg === '--fail-on-new-warnings') {
      failOnNewWarnings = true;
    }
  }
  return { base, head, includeWorkingTree, failOnNewWarnings };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const result = evaluateDiffCompliance(options);

  console.log(
    `[DIFF COMPLIANCE] ${result.base}...${result.head}: changedFiles=${result.changedFiles.length}, evaluatedTsFiles=${result.evaluatedFiles}, errors=${result.errorCount}, warnings=${result.warningCount}`,
  );
  for (const v of result.violations) {
    const tag = v.onChangedLine ? 'CHANGED LINE' : 'PRE-EXISTING';
    const logger = v.severity === 'error' ? console.error : console.warn;
    logger(
      `  - [${v.severity.toUpperCase()}][${tag}] ${v.ruleId} ${v.file}:${v.line} — ${v.message}`,
    );
  }
  if (!result.passed) {
    process.exit(1);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
