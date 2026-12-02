import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadToolInventory } from '../workflow/tool-guard.js';
import { validateHandoffFile, type HandoffKind } from '../workflow/validate-handoff.js';
import { evaluateArchGate } from './arch-gate.js';
import { scanRepositorySecrets } from './secret-scan.js';
import { runStaticAnalysis } from './static-analysis.js';

export interface PrCheckItem {
  id: string;
  name: string;
  status: 'pass' | 'fail' | 'warn';
  summary: string;
  details: string[];
}

export interface PrGateReport {
  generatedAt: string;
  base: string;
  head: string;
  passed: boolean;
  checks: PrCheckItem[];
}

interface PrChecksCliOptions {
  base: string;
  head: string;
  outDir: string;
  skipTests: boolean;
  allowOfflineAudit: boolean;
}

function parseArgs(argv: string[]): PrChecksCliOptions {
  let base = 'master';
  let head = 'HEAD';
  let outDir = 'reports';
  let skipTests = false;
  let allowOfflineAudit = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) {
      base = argv[++i] ?? base;
    } else if (arg === '--head' && argv[i + 1]) {
      head = argv[++i] ?? head;
    } else if (arg === '--out-dir' && argv[i + 1]) {
      outDir = argv[++i] ?? outDir;
    } else if (arg === '--skip-tests') {
      skipTests = true;
    } else if (arg === '--allow-offline-audit') {
      allowOfflineAudit = true;
    }
  }

  return { base, head, outDir, skipTests, allowOfflineAudit };
}

function runNpmScript(args: string[], rootDir: string): { exitCode: number; output: string } {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const res = spawnSync(command, args, {
    cwd: rootDir,
    shell: process.platform === 'win32',
    encoding: 'utf8',
  });
  const output = `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim();
  return { exitCode: res.status ?? 1, output };
}

function checkCheckpointsAndToolInventory(rootDir: string): PrCheckItem {
  const details: string[] = [];
  let failed = false;

  const checkpointsDir = path.resolve(rootDir, '.ai-workflow/checkpoints');
  let validatedCount = 0;

  if (fs.existsSync(checkpointsDir)) {
    for (const file of fs.readdirSync(checkpointsDir).sort()) {
      let kind: HandoffKind | null = null;
      if (file.endsWith('.plan.json')) kind = 'plan';
      else if (file.endsWith('.report.json')) kind = 'report';
      else if (file.endsWith('.review.json')) kind = 'review';
      if (!kind) continue;

      const relPath = `.ai-workflow/checkpoints/${file}`;
      const res = validateHandoffFile(kind, relPath, rootDir);
      validatedCount += 1;
      if (!res.valid) {
        failed = true;
        details.push(`${relPath}: ${res.errors.join('; ')}`);
      }
    }
  }

  const inventory = loadToolInventory(rootDir);
  if (Object.keys(inventory.agentTools).length === 0) {
    failed = true;
    details.push('No agent tool allowlists found under .claude/agents/*.md');
  } else {
    details.push(
      `Validated ${validatedCount} handoff artifact(s); loaded ${inventory.allAllowedTools.length} allowed tool(s) across ${Object.keys(inventory.agentTools).length} agents and ${inventory.mcpServers.length} MCP servers.`,
    );
  }

  return {
    id: 'reviewer-handoffs-and-tools',
    name: 'Reviewer Handoff Schemas & Tool Allowlist',
    status: failed ? 'fail' : 'pass',
    summary: failed
      ? 'One or more workflow handoffs or agent allowlists failed validation.'
      : `All ${validatedCount} handoff artifact(s) and agent tool allowlists valid.`,
    details,
  };
}

function checkTestWeakeningInDiff(base: string, head: string, rootDir: string): PrCheckItem {
  const details: string[] = [];
  try {
    const diff = execFileSync('git', ['diff', '-U0', `${base}...${head}`, '--', 'tests', 'ui'], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    const suspicious = /\b(?:describe|it|test)\.(?:skip|only)\b|\b(?:xit|xdescribe|fit|fdescribe)\b/;
    let currentFile = '';
    for (const line of diff.split(/\r?\n/)) {
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6);
      } else if (line.startsWith('+') && !line.startsWith('+++')) {
        const added = line.slice(1);
        if (
          /\.(test|spec)\.ts$/i.test(currentFile) &&
          suspicious.test(added)
        ) {
          details.push(`${currentFile}: added "${added.trim()}"`);
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      id: 'reviewer-no-weakened-tests',
      name: 'Diff Test-Integrity Guard',
      status: 'warn',
      summary: `Could not inspect git diff ${base}...${head} (${msg}).`,
      details: [msg],
    };
  }

  return {
    id: 'reviewer-no-weakened-tests',
    name: 'Diff Test-Integrity Guard',
    status: details.length > 0 ? 'fail' : 'pass',
    summary:
      details.length > 0
        ? `Detected ${details.length} skipped/focused test assertion(s) in diff.`
        : `No .skip/.only/xtest weakening detected in ${base}...${head}.`,
    details,
  };
}

function runNpmAuditCheck(rootDir: string, allowOfflineAudit: boolean): PrCheckItem {
  const prodAudit = runNpmScript(['audit', '--omit=dev', '--json', '--audit-level=high'], rootDir);
  const fullAudit = runNpmScript(['audit', '--json'], rootDir);

  const parseCounts = (raw: string): { high: number; critical: number; moderate: number; total: number } | null => {
    try {
      const start = raw.indexOf('{');
      if (start === -1) return null;
      const parsed = JSON.parse(raw.slice(start)) as {
        metadata?: { vulnerabilities?: Record<string, number> };
      };
      const v = parsed.metadata?.vulnerabilities;
      if (!v) return null;
      return {
        high: Number(v.high ?? 0),
        critical: Number(v.critical ?? 0),
        moderate: Number(v.moderate ?? 0),
        total: Number(v.total ?? 0),
      };
    } catch {
      return null;
    }
  };

  const prodCounts = parseCounts(prodAudit.output);
  const fullCounts = parseCounts(fullAudit.output);

  if (!prodCounts) {
    const summary = 'npm audit could not reach registry or parse JSON output.';
    return {
      id: 'npm-audit',
      name: 'npm Dependency Audit',
      status: allowOfflineAudit ? 'warn' : 'fail',
      summary,
      details: [prodAudit.output.slice(0, 400)],
    };
  }

  const prodBlocking = prodCounts.high + prodCounts.critical;
  const details = [
    `Production dependencies (--omit=dev): high=${prodCounts.high}, critical=${prodCounts.critical}, moderate=${prodCounts.moderate}, total=${prodCounts.total}`,
  ];
  if (fullCounts) {
    details.push(
      `All dependencies (including devDependencies): high=${fullCounts.high}, critical=${fullCounts.critical}, moderate=${fullCounts.moderate}, total=${fullCounts.total}`,
    );
  }

  return {
    id: 'npm-audit',
    name: 'npm Dependency Audit',
    status: prodBlocking > 0 ? 'fail' : fullCounts && fullCounts.high + fullCounts.critical > 0 ? 'warn' : 'pass',
    summary:
      prodBlocking > 0
        ? `Production dependencies have ${prodCounts.high} high and ${prodCounts.critical} critical vulnerabilities.`
        : `Production dependencies pass (--omit=dev: 0 high/critical).${fullCounts && fullCounts.high + fullCounts.critical > 0 ? ` DevDependencies report ${fullCounts.high} high, ${fullCounts.critical} critical.` : ''}`,
    details,
  };
}

/**
 * Formats a PrGateReport as Markdown.
 */
export function formatPrGateMarkdown(report: PrGateReport): string {
  const lines: string[] = [
    '# PR Governance, Security & Pre-Review Report',
    '',
    `- **Generated:** ${report.generatedAt}`,
    `- **Range:** \`${report.base}...${report.head}\``,
    `- **Overall Verdict:** **${report.passed ? 'PASSED' : 'FAILED'}**`,
    '',
    '| Check | Status | Summary |',
    '| --- | --- | --- |',
  ];

  for (const check of report.checks) {
    lines.push(`| ${check.name} | ${check.status.toUpperCase()} | ${check.summary} |`);
  }

  lines.push('', '## Details', '');
  for (const check of report.checks) {
    lines.push(`### ${check.name} (${check.status.toUpperCase()})`);
    lines.push(check.summary);
    for (const d of check.details) {
      lines.push(`- ${d}`);
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Runs all deterministic pre-review, security, static-analysis, and architecture gate checks.
 */
export function runPrChecks(options: PrChecksCliOptions, rootDir = process.cwd()): PrGateReport {
  const checks: PrCheckItem[] = [];

  const typecheckRes = runNpmScript(['run', 'typecheck'], rootDir);
  checks.push({
    id: 'typecheck',
    name: 'TypeScript Typecheck',
    status: typecheckRes.exitCode === 0 ? 'pass' : 'fail',
    summary: typecheckRes.exitCode === 0 ? 'tsc --noEmit exited 0.' : `tsc --noEmit failed (exit ${typecheckRes.exitCode}).`,
    details: typecheckRes.exitCode === 0 ? [] : typecheckRes.output.split(/\r?\n/).slice(0, 20),
  });

  if (!options.skipTests) {
    const testRes = runNpmScript(['test'], rootDir);
    checks.push({
      id: 'tests',
      name: 'Automated Test Suite',
      status: testRes.exitCode === 0 ? 'pass' : 'fail',
      summary: testRes.exitCode === 0 ? 'npm test exited 0.' : `npm test failed (exit ${testRes.exitCode}).`,
      details: testRes.output.split(/\r?\n/).slice(-15),
    });
  }

  checks.push(checkCheckpointsAndToolInventory(rootDir));
  checks.push(checkTestWeakeningInDiff(options.base, options.head, rootDir));
  checks.push(runNpmAuditCheck(rootDir, options.allowOfflineAudit));

  const secretReport = scanRepositorySecrets(rootDir);
  checks.push({
    id: 'secret-scan',
    name: 'Secret Scan',
    status: secretReport.passed ? 'pass' : 'fail',
    summary: secretReport.passed
      ? `Scanned ${secretReport.filesScanned} file(s); 0 secrets found.`
      : `Found ${secretReport.findings.length} potential secret(s).`,
    details: secretReport.findings.map(
      (f) => `[${f.severity.toUpperCase()}] ${f.ruleId} ${f.file}:${f.line} — ${f.description}`,
    ),
  });

  const staticReport = runStaticAnalysis(rootDir);
  checks.push({
    id: 'static-analysis',
    name: 'Deterministic Static Analysis',
    status: staticReport.passed ? (staticReport.warningCount > 0 ? 'warn' : 'pass') : 'fail',
    summary: `Scanned ${staticReport.filesScanned} TypeScript file(s); errors=${staticReport.errorCount}, warnings=${staticReport.warningCount}.`,
    details: staticReport.findings.map(
      (f) => `[${f.severity.toUpperCase()}] ${f.ruleId} (${f.ruleName}) ${f.file}:${f.line} — ${f.message}`,
    ),
  });

  const archGate = evaluateArchGate({ rootDir, base: options.base, head: options.head });
  checks.push({
    id: 'architecture-gate',
    name: 'ADLC Architecture & Human-Review Gate',
    status: archGate.passed ? 'pass' : 'fail',
    summary: archGate.passed
      ? `Checked ${archGate.commitsChecked} commit(s) (${archGate.aiAssistedCommits} AI-assisted); human review & test rules satisfied.`
      : `Architecture gate failed with ${archGate.errors.length} violation(s).`,
    details: [...archGate.errors, ...archGate.warnings],
  });

  const passed = checks.every((c) => c.status !== 'fail');
  return {
    generatedAt: new Date().toISOString(),
    base: options.base,
    head: options.head,
    passed,
    checks,
  };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const report = runPrChecks(options);

  const outDirAbs = path.resolve(process.cwd(), options.outDir);
  fs.mkdirSync(outDirAbs, { recursive: true });
  const jsonPath = path.join(outDirAbs, 'pr-gate-report.json');
  const mdPath = path.join(outDirAbs, 'pr-gate-report.md');
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(mdPath, formatPrGateMarkdown(report), 'utf8');

  for (const check of report.checks) {
    console.log(`[${check.status.toUpperCase()}] ${check.name}: ${check.summary}`);
  }
  console.log(`Reports written to ${path.relative(process.cwd(), jsonPath)} and ${path.relative(process.cwd(), mdPath)}`);

  if (!report.passed) {
    process.exit(1);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
