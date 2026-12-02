import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  scanFileProvenanceMarkers,
  validateCommitMessage,
} from './provenance.js';

export interface ArchGateCommitInput {
  sha: string;
  subject: string;
  message: string;
  filesChanged: string[];
  fileContents?: Record<string, string>;
}

export interface ArchGateOptions {
  rootDir?: string;
  base?: string;
  head?: string;
  commits?: ArchGateCommitInput[];
}

export interface ArchGateResult {
  passed: boolean;
  commitsChecked: number;
  aiAssistedCommits: number;
  productionFilesChanged: string[];
  testFilesChanged: string[];
  errors: string[];
  warnings: string[];
}

function isTestFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  return (
    normalized.startsWith('tests/') ||
    normalized.endsWith('.test.ts') ||
    normalized.endsWith('.spec.ts')
  );
}

function isProductionCodeFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  if (isTestFile(normalized)) return false;
  return (
    (normalized.startsWith('src/') ||
      normalized.startsWith('scripts/') ||
      normalized.startsWith('ui/src/')) &&
    /\.(ts|js|mjs|cjs)$/i.test(normalized)
  );
}

function runGit(args: string[], rootDir: string): string {
  return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' });
}

function loadCommitsFromGit(
  base: string,
  head: string,
  rootDir: string,
): ArchGateCommitInput[] {
  // Merge commits (e.g. GitHub's synthetic pull_request merge commit) carry no authored
  // ADLC trailers; only the real commits in the range are validated.
  const shasOutput = runGit(
    ['rev-list', '--reverse', '--no-merges', `${base}..${head}`],
    rootDir,
  );
  const shas = shasOutput
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return shas.map((sha) => {
    const raw = runGit(['show', '-s', '--format=%s%x00%B', sha], rootDir);
    const [subject = '', message = ''] = raw.split('\0');
    const filesRaw = runGit(
      ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha],
      rootDir,
    );
    const filesChanged = filesRaw
      .split(/\r?\n/)
      .map((f) => f.trim().replace(/\\/g, '/'))
      .filter((f) => f.length > 0);

    return {
      sha,
      subject: subject.trim(),
      message,
      filesChanged,
    };
  });
}

const TESTS_NOT_NEEDED_TRAILER = 'tests-not-needed';
const MIN_TESTS_NOT_NEEDED_REASON_LENGTH = 10;
const PLACEHOLDER_REASON = /^(?:tbd|todo|n\/?a|none|unknown|pending|placeholder|<[^>]*>)$/i;

/**
 * Returns the documented `Tests-Not-Needed: <reason>` exception for a commit, or null when the
 * trailer is absent or its reason is empty / a placeholder.
 */
function getTestsNotNeededReason(trailers: Record<string, string[]>): string | null {
  const values = trailers[TESTS_NOT_NEEDED_TRAILER];
  const reason = values?.[values.length - 1]?.trim() ?? '';
  if (reason.length < MIN_TESTS_NOT_NEEDED_REASON_LENGTH || PLACEHOLDER_REASON.test(reason)) {
    return null;
  }
  return reason;
}

/**
 * Evaluates the ADLC Architecture Gate across a change set:
 * - Fails if an AI-assisted change lacks a valid `Human-Reviewed-By` trailer or marker.
 * - Fails if an AI-assisted commit changes production code without changing a test file in the
 *   same commit, unless it carries a `Tests-Not-Needed: <reason>` trailer.
 * - Fails if any commit lacks a valid `ADLC-Checklist` trailer or includes AI Co-authored-by attribution.
 */
export function evaluateArchGate(options: ArchGateOptions = {}): ArchGateResult {
  const rootDir = options.rootDir ?? process.cwd();
  const base = options.base ?? 'master';
  const head = options.head ?? 'HEAD';
  const commits = options.commits ?? loadCommitsFromGit(base, head, rootDir);

  const errors: string[] = [];
  const warnings: string[] = [];
  const allChangedFiles = new Set<string>();
  let aiAssistedCommits = 0;

  if (commits.length === 0) {
    warnings.push(`No commits found in range ${base}..${head}.`);
  }

  for (const commit of commits) {
    const shortSha = commit.sha.slice(0, 7);
    const validation = validateCommitMessage(commit.message);
    if (!validation.valid) {
      for (const err of validation.errors) {
        errors.push(`Commit ${shortSha} (${commit.subject}): ${err}`);
      }
    }
    for (const w of validation.warnings) {
      warnings.push(`Commit ${shortSha} (${commit.subject}): ${w}`);
    }

    let commitAiAssisted = validation.aiAssisted === true;

    for (const relFile of commit.filesChanged) {
      const normalized = relFile.replace(/\\/g, '/');
      allChangedFiles.add(normalized);

      let content = commit.fileContents?.[normalized];
      if (content === undefined && /\.(ts|js|mjs|cjs|md|html)$/i.test(normalized)) {
        const abs = path.resolve(rootDir, normalized);
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
          content = fs.readFileSync(abs, 'utf8');
        }
      }

      if (content !== undefined && isProductionCodeFile(normalized)) {
        const markers = scanFileProvenanceMarkers(normalized, content);
        for (const marker of markers) {
          if (marker.assisted === 'yes') {
            commitAiAssisted = true;
            if (!marker.reviewedBy && !validation.humanReviewedBy) {
              errors.push(
                `${normalized}:${marker.line}: File has @ai-provenance assisted=yes without reviewed-by or commit Human-Reviewed-By trailer.`,
              );
            }
          }
          if (!marker.valid) {
            for (const err of marker.errors) {
              errors.push(`${normalized}:${marker.line}: ${err}`);
            }
          }
        }
      }
    }

    if (commitAiAssisted) {
      const commitProdFiles = commit.filesChanged.filter(isProductionCodeFile);
      const commitHasTests = commit.filesChanged.some(isTestFile);
      if (commitProdFiles.length > 0 && !commitHasTests) {
        const reason = getTestsNotNeededReason(validation.trailers);
        if (reason === null) {
          errors.push(
            `Commit ${shortSha} (${commit.subject}) is AI-assisted and changes ${commitProdFiles.length} production file(s) (${commitProdFiles.join(', ')}) without changing a test file in the same commit; add tests or a "Tests-Not-Needed: <reason>" trailer.`,
          );
        } else {
          warnings.push(
            `Commit ${shortSha} (${commit.subject}): tests waived via Tests-Not-Needed: ${reason}`,
          );
        }
      }

      aiAssistedCommits += 1;
      if (!validation.humanReviewedBy) {
        errors.push(
          `Commit ${shortSha} (${commit.subject}) is AI-assisted but has no valid Human-Reviewed-By trailer.`,
        );
      }
    }
  }

  const productionFilesChanged = Array.from(allChangedFiles).filter(isProductionCodeFile).sort();
  const testFilesChanged = Array.from(allChangedFiles).filter(isTestFile).sort();

  return {
    passed: errors.length === 0,
    commitsChecked: commits.length,
    aiAssistedCommits,
    productionFilesChanged,
    testFilesChanged,
    errors,
    warnings,
  };
}

function parseCliArgs(argv: string[]): { base: string; head: string } {
  let base = 'master';
  let head = 'HEAD';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base' && argv[i + 1]) {
      base = argv[++i] ?? base;
    } else if (argv[i] === '--head' && argv[i + 1]) {
      head = argv[++i] ?? head;
    }
  }
  return { base, head };
}

function main(): void {
  const { base, head } = parseCliArgs(process.argv.slice(2));
  const result = evaluateArchGate({ base, head });
  console.log(
    `[ARCH GATE] Range ${base}..${head}: commits=${result.commitsChecked}, aiAssisted=${result.aiAssistedCommits}, prodFiles=${result.productionFilesChanged.length}, testFiles=${result.testFilesChanged.length}`,
  );
  for (const w of result.warnings) {
    console.warn(`  [WARN] ${w}`);
  }
  if (!result.passed) {
    console.error('[ARCH GATE BLOCKED]');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  console.log('[ARCH GATE PASSED] Human review provenance and test coverage requirements satisfied.');
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
