import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface CommitValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  trailers: Record<string, string[]>;
  aiAssisted: boolean | null;
  aiTool: string | null;
  humanReviewedBy: string | null;
  checklist: string | null;
}

export interface FileProvenanceMarker {
  file: string;
  line: number;
  assisted: string | null;
  tool: string | null;
  reviewedBy: string | null;
  raw: string;
  valid: boolean;
  errors: string[];
}

export interface ProvenanceLogEntry {
  recordedAt: string;
  commit: string;
  branch: string;
  author: string;
  authorDate: string;
  subject: string;
  aiAssisted: boolean;
  aiTool: string | null;
  humanReviewedBy: string | null;
  adlcChecklist: string;
  filesChanged: string[];
  fileMarkers: FileProvenanceMarker[];
}

export interface CommitRangeEntry {
  commit: string;
  subject: string;
  validation: CommitValidationResult;
}

export interface RangeValidationResult {
  valid: boolean;
  commits: CommitRangeEntry[];
  errors: string[];
}

export const PROVENANCE_LOG_REL_PATH = '.ai-workflow/provenance.jsonl';

const VALID_CHECKLIST_KEYWORDS = new Set(['verified', 'pass', 'passed']);
const VALID_CHECKLIST_ITEMS = new Set([
  'tests',
  'typecheck',
  'arch',
  'security',
  'scope',
]);

const PLACEHOLDER_VALUES = new Set([
  '',
  'tbd',
  'todo',
  'n/a',
  'na',
  'unknown',
  '<name>',
  '<tool>',
  'placeholder',
  'pending',
]);

const AI_ATTRIBUTION_PATTERNS: RegExp[] = [
  /\bclaude\b/i,
  /\banthropic\b/i,
  /\bopenai\b/i,
  /\bchatgpt\b/i,
  /\bgpt-[345o]/i,
  /\bcopilot\b/i,
  /\bcursor\b/i,
  /\bgemini\b/i,
  /\bantigravity\b/i,
  /\bcodeium\b/i,
  /\btabnine\b/i,
  /\bwindsurf\b/i,
  /\bdevin\b/i,
  /\bai[-_ ]?assistant\b/i,
  /\[bot\]/i,
];

function isPlaceholder(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (PLACEHOLDER_VALUES.has(normalized)) return true;
  if (/^<[^>]+>$/.test(normalized)) return true;
  return false;
}

function stripGitComments(rawMessage: string): string {
  const lines = rawMessage.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    if (/^#\s*-+\s*>8\s*-+/.test(line)) {
      break;
    }
    if (line.startsWith('#')) {
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n').trimEnd();
}

/**
 * Parses git trailers from the trailing non-empty paragraph of a commit message.
 */
export function parseCommitTrailers(rawMessage: string): Record<string, string[]> {
  const cleaned = stripGitComments(rawMessage);
  if (!cleaned.trim()) {
    return {};
  }

  const paragraphs = cleaned.split(/\n\s*\n/);
  const lastParagraph = paragraphs[paragraphs.length - 1] ?? '';
  const trailers: Record<string, string[]> = {};

  for (const line of lastParagraph.split('\n')) {
    const match = line.match(/^([A-Za-z0-9-]+):\s*(.+)$/);
    if (!match?.[1] || match[2] === undefined) {
      continue;
    }
    const key = match[1].toLowerCase();
    const val = match[2].trim();
    if (!trailers[key]) {
      trailers[key] = [];
    }
    trailers[key].push(val);
  }

  return trailers;
}

function getLastTrailer(trailers: Record<string, string[]>, key: string): string | null {
  const values = trailers[key.toLowerCase()];
  if (!values || values.length === 0) return null;
  return values[values.length - 1] ?? null;
}

function validateChecklistValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (isPlaceholder(trimmed)) {
    return 'ADLC-Checklist trailer must not be empty or a placeholder (use "ADLC-Checklist: verified").';
  }
  const lower = trimmed.toLowerCase();
  if (VALID_CHECKLIST_KEYWORDS.has(lower)) {
    return null;
  }
  const parts = lower
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length === 0) {
    return 'ADLC-Checklist trailer must not be empty.';
  }
  const invalid = parts.filter((p) => !VALID_CHECKLIST_ITEMS.has(p));
  if (invalid.length > 0) {
    return `ADLC-Checklist contains unrecognized token(s): ${invalid.join(', ')}. Allowed: verified or comma-separated ${Array.from(VALID_CHECKLIST_ITEMS).join(', ')}.`;
  }
  return null;
}

/**
 * Validates ADLC checklist and AI provenance trailers in a commit message.
 */
export function validateCommitMessage(rawMessage: string): CommitValidationResult {
  const cleaned = stripGitComments(rawMessage);
  const errors: string[] = [];
  const warnings: string[] = [];
  const trailers = parseCommitTrailers(rawMessage);

  // Reject any AI Co-authored-by attribution anywhere in the commit message.
  for (const line of cleaned.split(/\r?\n/)) {
    if (/^\s*co-authored-by\s*:/i.test(line)) {
      if (AI_ATTRIBUTION_PATTERNS.some((re) => re.test(line))) {
        errors.push(`Prohibited AI Co-authored-by line found: "${line.trim()}".`);
      }
    }
  }

  const checklist = getLastTrailer(trailers, 'adlc-checklist');
  if (checklist === null) {
    errors.push('Missing required trailer: "ADLC-Checklist: verified".');
  } else {
    const checklistError = validateChecklistValue(checklist);
    if (checklistError) {
      errors.push(checklistError);
    }
  }

  const aiAssistedRaw = getLastTrailer(trailers, 'ai-assisted');
  let aiAssisted: boolean | null = null;
  if (aiAssistedRaw === null) {
    errors.push('Missing required trailer: "AI-Assisted: yes|no".');
  } else {
    const lower = aiAssistedRaw.trim().toLowerCase();
    if (lower === 'yes') {
      aiAssisted = true;
    } else if (lower === 'no') {
      aiAssisted = false;
    } else {
      errors.push(`Invalid "AI-Assisted" value "${aiAssistedRaw}". Expected "yes" or "no".`);
    }
  }

  const aiTool = getLastTrailer(trailers, 'ai-tool');
  const humanReviewedBy = getLastTrailer(trailers, 'human-reviewed-by');

  if (aiAssisted === true) {
    if (aiTool === null || isPlaceholder(aiTool) || aiTool.trim().toLowerCase() === 'none') {
      errors.push('AI-Assisted is "yes", so a non-placeholder "AI-Tool: <name>" trailer is required.');
    }
    if (
      humanReviewedBy === null ||
      isPlaceholder(humanReviewedBy) ||
      humanReviewedBy.trim().toLowerCase() === 'none'
    ) {
      errors.push(
        'AI-Assisted is "yes", so a non-placeholder "Human-Reviewed-By: <name>" trailer is required.',
      );
    } else if (AI_ATTRIBUTION_PATTERNS.some((re) => re.test(humanReviewedBy))) {
      errors.push(`Human-Reviewed-By must name a human reviewer, not an AI tool ("${humanReviewedBy}").`);
    }
  } else if (aiAssisted === false) {
    if (aiTool !== null && aiTool.trim().toLowerCase() !== 'none' && aiTool.trim().toLowerCase() !== 'n/a') {
      warnings.push(`AI-Assisted is "no" but AI-Tool is set to "${aiTool}".`);
    }
    if (humanReviewedBy !== null && isPlaceholder(humanReviewedBy)) {
      errors.push('Human-Reviewed-By must not be a placeholder when provided.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    trailers,
    aiAssisted,
    aiTool,
    humanReviewedBy,
    checklist,
  };
}

/**
 * Parses optional per-file `@ai-provenance:` markers from source file contents.
 */
export function scanFileProvenanceMarkers(
  filePath: string,
  content: string,
): FileProvenanceMarker[] {
  const markers: FileProvenanceMarker[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const match = line.match(/(?:\/\/|\/\*|#)\s*@ai-provenance:\s*(.+?)(?:\*\/)?$/);
    if (!match?.[1]) return;

    const rawBody = match[1].trim();
    const attrs: Record<string, string> = {};
    const attrRegex = /([a-z-]+)=(?:"([^"]*)"|'([^']*)'|(\S+))/gi;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRegex.exec(rawBody)) !== null) {
      const k = (attrMatch[1] ?? '').toLowerCase();
      const v = (attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '').trim();
      attrs[k] = v;
    }

    const assisted = attrs.assisted ?? null;
    const tool = attrs.tool ?? null;
    const reviewedBy = attrs['reviewed-by'] ?? null;
    const errors: string[] = [];

    if (assisted !== 'yes' && assisted !== 'no') {
      errors.push('Marker must specify assisted=yes or assisted=no.');
    }
    if (assisted === 'yes') {
      if (!tool || isPlaceholder(tool)) {
        errors.push('Marker with assisted=yes requires a non-placeholder tool=<name>.');
      }
      if (!reviewedBy || isPlaceholder(reviewedBy)) {
        errors.push('Marker with assisted=yes requires a non-placeholder reviewed-by=<name>.');
      }
    }

    markers.push({
      file: filePath,
      line: idx + 1,
      assisted,
      tool,
      reviewedBy,
      raw: line.trim(),
      valid: errors.length === 0,
      errors,
    });
  });

  return markers;
}

/**
 * Reads all recorded entries from `.ai-workflow/provenance.jsonl`.
 */
export function readProvenanceLog(rootDir = process.cwd()): ProvenanceLogEntry[] {
  const logPath = path.resolve(rootDir, PROVENANCE_LOG_REL_PATH);
  if (!fs.existsSync(logPath)) {
    return [];
  }
  const raw = fs.readFileSync(logPath, 'utf8');
  const entries: ProvenanceLogEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    entries.push(JSON.parse(trimmed) as ProvenanceLogEntry);
  }
  return entries;
}

/**
 * Appends a provenance entry to `.ai-workflow/provenance.jsonl`, deduplicating by commit hash.
 */
export function appendProvenanceEntry(
  entry: ProvenanceLogEntry,
  rootDir = process.cwd(),
): { appended: boolean; path: string } {
  const logPath = path.resolve(rootDir, PROVENANCE_LOG_REL_PATH);
  fs.mkdirSync(path.dirname(logPath), { recursive: true });

  const existing = readProvenanceLog(rootDir);
  if (existing.some((item) => item.commit === entry.commit)) {
    return { appended: false, path: logPath };
  }

  fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, 'utf8');
  return { appended: true, path: logPath };
}

function runGit(args: string[], rootDir: string): string {
  return execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' });
}

/**
 * Extracts commit metadata and provenance trailers from git and appends to `.ai-workflow/provenance.jsonl`.
 */
export function recordCommitProvenance(
  commitRef = 'HEAD',
  rootDir = process.cwd(),
): {
  recorded: boolean;
  skippedReason?: string;
  entry?: ProvenanceLogEntry;
  validationErrors?: string[];
} {
  const rawMeta = runGit(
    ['show', '-s', '--format=%H%x00%an <%ae>%x00%aI%x00%s%x00%B', commitRef],
    rootDir,
  );
  const parts = rawMeta.split('\0');
  const commit = (parts[0] ?? '').trim();
  const author = (parts[1] ?? '').trim();
  const authorDate = (parts[2] ?? '').trim();
  const subject = (parts[3] ?? '').trim();
  const fullMessage = (parts[4] ?? '').trimEnd();

  const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'], rootDir).trim();
  const changedOutput = runGit(
    ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', commit],
    rootDir,
  );
  const filesChanged = changedOutput
    .split(/\r?\n/)
    .map((f) => f.trim().replace(/\\/g, '/'))
    .filter((f) => f.length > 0);

  if (
    filesChanged.length > 0 &&
    filesChanged.every((f) => f === PROVENANCE_LOG_REL_PATH)
  ) {
    return {
      recorded: false,
      skippedReason: 'Commit only updates .ai-workflow/provenance.jsonl (ledger sync).',
    };
  }

  const validation = validateCommitMessage(fullMessage);
  const fileMarkers: FileProvenanceMarker[] = [];

  for (const relFile of filesChanged) {
    const absFile = path.resolve(rootDir, relFile);
    if (!fs.existsSync(absFile)) continue;
    const stat = fs.statSync(absFile);
    if (!stat.isFile() || stat.size > 512_000) continue;
    if (relFile.startsWith('tests/') || /\.(test|spec)\./i.test(relFile)) continue;
    if (!/\.(ts|js|mjs|cjs)$/i.test(relFile)) continue;
    const content = fs.readFileSync(absFile, 'utf8');
    fileMarkers.push(...scanFileProvenanceMarkers(relFile, content));
  }

  const entry: ProvenanceLogEntry = {
    recordedAt: new Date().toISOString(),
    commit,
    branch,
    author,
    authorDate,
    subject,
    aiAssisted: validation.aiAssisted ?? false,
    aiTool: validation.aiTool,
    humanReviewedBy: validation.humanReviewedBy,
    adlcChecklist: validation.checklist ?? 'missing',
    filesChanged,
    fileMarkers,
  };

  const result = appendProvenanceEntry(entry, rootDir);
  return {
    recorded: result.appended,
    ...(result.appended ? {} : { skippedReason: `Commit ${commit.slice(0, 7)} already recorded.` }),
    entry,
    ...(validation.valid ? {} : { validationErrors: validation.errors }),
  };
}

/**
 * Validates commit trailers across every commit in `base..head`.
 */
export function validateCommitRange(
  base: string,
  head: string,
  rootDir = process.cwd(),
): RangeValidationResult {
  const shasOutput = runGit(['rev-list', '--no-merges', `${base}..${head}`], rootDir);
  const shas = shasOutput
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const commits: CommitRangeEntry[] = [];
  const errors: string[] = [];

  for (const sha of shas) {
    const raw = runGit(['show', '-s', '--format=%s%x00%B', sha], rootDir);
    const [subject = '', message = ''] = raw.split('\0');
    const validation = validateCommitMessage(message);
    commits.push({ commit: sha, subject: subject.trim(), validation });
    if (!validation.valid) {
      for (const err of validation.errors) {
        errors.push(`${sha.slice(0, 7)} (${subject.trim()}): ${err}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    commits,
    errors,
  };
}

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  tsx scripts/adlc/provenance.ts check-msg <commit-msg-file>',
      '  tsx scripts/adlc/provenance.ts record-commit [git-ref]',
      '  tsx scripts/adlc/provenance.ts check-range <base> <head>',
    ].join('\n'),
  );
}

function main(): void {
  const [, , command, arg1, arg2] = process.argv;

  if (command === 'check-msg' && arg1) {
    const msgPath = path.resolve(process.cwd(), arg1);
    if (!fs.existsSync(msgPath)) {
      console.error(`[PROVENANCE ERROR] Commit message file not found: ${arg1}`);
      process.exit(1);
    }
    const content = fs.readFileSync(msgPath, 'utf8');
    const result = validateCommitMessage(content);
    for (const warning of result.warnings) {
      console.warn(`[PROVENANCE WARNING] ${warning}`);
    }
    if (!result.valid) {
      console.error('[PROVENANCE BLOCKED] Commit message failed ADLC & provenance checks:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      console.error('\nRequired trailer template:');
      console.error('  ADLC-Checklist: verified');
      console.error('  AI-Assisted: yes|no');
      console.error('  AI-Tool: <tool-name>           # required when AI-Assisted: yes');
      console.error('  Human-Reviewed-By: <name>      # required when AI-Assisted: yes');
      process.exit(1);
    }
    console.log(
      `[PROVENANCE OK] ADLC-Checklist=${result.checklist}, AI-Assisted=${result.aiAssisted ? 'yes' : 'no'}`,
    );
    return;
  }

  if (command === 'record-commit') {
    const ref = arg1 ?? 'HEAD';
    const outcome = recordCommitProvenance(ref);
    if (outcome.validationErrors && outcome.validationErrors.length > 0) {
      console.error(
        `[PROVENANCE WARNING] Commit ${ref} has trailer errors: ${outcome.validationErrors.join('; ')}`,
      );
    }
    if (outcome.recorded) {
      console.log(
        `[PROVENANCE RECORDED] ${outcome.entry?.commit.slice(0, 7)} -> ${PROVENANCE_LOG_REL_PATH}`,
      );
    } else {
      console.log(`[PROVENANCE SKIPPED] ${outcome.skippedReason ?? 'Already recorded.'}`);
    }
    return;
  }

  if (command === 'check-range' && arg1 && arg2) {
    const result = validateCommitRange(arg1, arg2);
    console.log(
      `Checked ${result.commits.length} commit(s) in ${arg1}..${arg2}.`,
    );
    if (!result.valid) {
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log('[PROVENANCE RANGE OK] All commits pass ADLC & provenance rules.');
    return;
  }

  printUsage();
  process.exit(1);
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
