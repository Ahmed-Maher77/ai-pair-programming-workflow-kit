import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

export interface StaticFinding {
  ruleId: string;
  ruleName: string;
  severity: 'error' | 'warning';
  file: string;
  line: number;
  message: string;
}

export interface StaticAnalysisReport {
  passed: boolean;
  filesScanned: number;
  errorCount: number;
  warningCount: number;
  findings: StaticFinding[];
}

function getLine(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

/**
 * Runs deterministic TypeScript AST static analysis rules over a single file's content.
 */
export function analyzeStaticContent(filePath: string, content: string): StaticFinding[] {
  const normalized = filePath.replace(/\\/g, '/');
  const sourceFile = ts.createSourceFile(
    normalized,
    content,
    ts.ScriptTarget.ES2023,
    true,
    ts.ScriptKind.TS,
  );
  const findings: StaticFinding[] = [];
  const isDomainFile = normalized.startsWith('src/issues/');

  const visit = (node: ts.Node): void => {
    // SA-001: forbid eval() and new Function()
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'eval') {
      findings.push({
        ruleId: 'SA-001',
        ruleName: 'no-eval',
        severity: 'error',
        file: normalized,
        line: getLine(sourceFile, node),
        message: 'Dynamic code execution via eval() is prohibited.',
      });
    }
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'Function'
    ) {
      findings.push({
        ruleId: 'SA-001',
        ruleName: 'no-eval',
        severity: 'error',
        file: normalized,
        line: getLine(sourceFile, node),
        message: 'Dynamic code execution via new Function() is prohibited.',
      });
    }

    // SA-002: forbid explicit `any` type annotations
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      findings.push({
        ruleId: 'SA-002',
        ruleName: 'no-explicit-any',
        severity: 'error',
        file: normalized,
        line: getLine(sourceFile, node),
        message: 'Explicit "any" type weakens strict TypeScript guarantees; use "unknown" or a typed interface.',
      });
    }

    // SA-003: forbid shell-interpolated exec/execSync calls
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'exec' || node.expression.text === 'execSync')
    ) {
      const firstArg = node.arguments[0];
      if (!firstArg || !ts.isStringLiteral(firstArg)) {
        findings.push({
          ruleId: 'SA-003',
          ruleName: 'no-unsafe-exec',
          severity: 'error',
          file: normalized,
          line: getLine(sourceFile, node),
          message: `Unsafe ${node.expression.text}() with dynamic command string; use execFile/execFileSync with argument arrays.`,
        });
      }
    }

    // SA-004: forbid empty catch blocks
    if (ts.isCatchClause(node) && node.block.statements.length === 0) {
      findings.push({
        ruleId: 'SA-004',
        ruleName: 'no-empty-catch',
        severity: 'error',
        file: normalized,
        line: getLine(sourceFile, node),
        message: 'Empty catch block silently swallows errors.',
      });
    }

    // SA-005: forbid console.log in domain modules (src/issues/)
    if (
      isDomainFile &&
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'console' &&
      node.expression.name.text === 'log'
    ) {
      findings.push({
        ruleId: 'SA-005',
        ruleName: 'no-console-log-in-domain',
        severity: 'warning',
        file: normalized,
        line: getLine(sourceFile, node),
        message: 'Domain layer under src/issues/ should not emit console.log() diagnostics.',
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return findings;
}

function collectTypeScriptFiles(rootDir: string, dirs: string[]): string[] {
  const results: string[] = [];
  const walk = (absDir: string): void => {
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
        results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
      }
    }
  };
  for (const dir of dirs) {
    walk(path.resolve(rootDir, dir));
  }
  return results.sort();
}

/**
 * Runs static analysis across `src/**` and `scripts/**` (or a specified file subset).
 */
export function runStaticAnalysis(
  rootDir = process.cwd(),
  onlyFiles?: string[],
): StaticAnalysisReport {
  const files = onlyFiles ?? collectTypeScriptFiles(rootDir, ['src', 'scripts']);
  const findings: StaticFinding[] = [];
  let filesScanned = 0;

  for (const relPath of files) {
    const normalized = relPath.replace(/\\/g, '/');
    if (!normalized.endsWith('.ts') || normalized.endsWith('.d.ts')) continue;
    const absPath = path.resolve(rootDir, normalized);
    if (!fs.existsSync(absPath)) continue;
    const content = fs.readFileSync(absPath, 'utf8');
    filesScanned += 1;
    findings.push(...analyzeStaticContent(normalized, content));
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  return {
    passed: errorCount === 0,
    filesScanned,
    errorCount,
    warningCount,
    findings,
  };
}

function main(): void {
  const report = runStaticAnalysis();
  console.log(
    `[STATIC ANALYSIS] Scanned ${report.filesScanned} file(s); errors=${report.errorCount}, warnings=${report.warningCount}`,
  );
  for (const finding of report.findings) {
    console.error(
      `  - [${finding.severity.toUpperCase()}] ${finding.ruleId} (${finding.ruleName}) ${finding.file}:${finding.line} — ${finding.message}`,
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
