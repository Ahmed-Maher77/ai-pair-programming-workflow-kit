import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export type RuleId =
  | 'ARCH-001'
  | 'ARCH-002'
  | 'ARCH-003'
  | 'ARCH-004'
  | 'ARCH-005'
  | 'ARCH-006';

export type RuleSeverity = 'error' | 'warning';

export interface RuleDefinition {
  id: RuleId;
  name: string;
  title: string;
  description: string;
  defaultSeverity: RuleSeverity;
}

export interface RuleViolation {
  ruleId: RuleId;
  ruleName: string;
  severity: RuleSeverity;
  file: string;
  line: number;
  message: string;
}

export interface RuleReport {
  ruleId: RuleId;
  name: string;
  title: string;
  status: 'pass' | 'warn' | 'fail';
  errorCount: number;
  warningCount: number;
  filesChecked: number;
  violations: RuleViolation[];
}

export interface ComplianceSummary {
  totalRules: number;
  passedRules: number;
  warnedRules: number;
  failedRules: number;
  totalFilesChecked: number;
  errorCount: number;
  warningCount: number;
}

export interface ComplianceReport {
  generatedAt: string;
  passed: boolean;
  summary: ComplianceSummary;
  rules: RuleReport[];
  violations: RuleViolation[];
}

export interface SourceInput {
  path: string;
  content: string;
}

export const ARCHITECTURE_RULES: readonly RuleDefinition[] = [
  {
    id: 'ARCH-001',
    name: 'routes-thin',
    title: 'Routes Stay Thin HTTP Adapters',
    description:
      'Express route modules (src/**/routes.ts) may only depend on express, ./service.js, and ./types.js; no direct repository, validation, SQLite, or SQL logic.',
    defaultSeverity: 'error',
  },
  {
    id: 'ARCH-002',
    name: 'service-owns-business-rules',
    title: 'Service Layer Owns Business Rules',
    description:
      'Service modules (src/**/service.ts) stay independent of HTTP/SQLite drivers, and operational scripts should not bypass services to call repositories directly.',
    defaultSeverity: 'error',
  },
  {
    id: 'ARCH-003',
    name: 'repository-only-sql',
    title: 'Repository Owns SQL Persistence Only',
    description:
      'Repository modules (src/**/repository.ts) must not depend on HTTP/service/validation/error layers or perform domain read-modify-write merges.',
    defaultSeverity: 'error',
  },
  {
    id: 'ARCH-004',
    name: 'validation-separate',
    title: 'Validation Remains Pure and Separate',
    description:
      'Validation modules (src/**/validation.ts) must remain pure without Express/SQLite/repository/service imports, and routes/repositories must not embed validation.',
    defaultSeverity: 'error',
  },
  {
    id: 'ARCH-005',
    name: 'js-import-extensions',
    title: 'NodeNext .js Relative Import Extensions',
    description:
      'Every relative import, re-export, or dynamic import under src/, scripts/, and tests/ must use an explicit .js/.mjs/.cjs/.json extension.',
    defaultSeverity: 'error',
  },
  {
    id: 'ARCH-006',
    name: 'parameterised-sql',
    title: 'Parameterised SQL Queries Only',
    description:
      'All SQL passed to .prepare() or .exec() in src/ and scripts/ must avoid string concatenation and untrusted template interpolation.',
    defaultSeverity: 'error',
  },
] as const;

const RULE_BY_ID = new Map<RuleId, RuleDefinition>(
  ARCHITECTURE_RULES.map((rule) => [rule.id, rule]),
);

const SQL_LITERAL_PATTERN =
  /\b(?:SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|DROP\s+TABLE)\b/i;

const UNTRUSTED_SQL_IDENTIFIERS = new Set([
  'id',
  'filter',
  'input',
  'raw',
  'req',
  'query',
  'body',
  'params',
  'sort',
  'status',
  'priority',
  'search',
  'title',
  'description',
]);

function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

function getLine(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function parseSourceFile(filePath: string, content: string): ts.SourceFile {
  return ts.createSourceFile(
    normalizePath(filePath),
    content,
    ts.ScriptTarget.ES2023,
    true,
    ts.ScriptKind.TS,
  );
}

interface ImportEntry {
  specifier: string;
  line: number;
}

function collectModuleSpecifiers(sf: ts.SourceFile): ImportEntry[] {
  const entries: ImportEntry[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      entries.push({ specifier: node.moduleSpecifier.text, line: getLine(sf, node) });
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      entries.push({ specifier: node.moduleSpecifier.text, line: getLine(sf, node) });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      entries.push({ specifier: node.arguments[0].text, line: getLine(sf, node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return entries;
}

function makeViolation(
  ruleId: RuleId,
  severity: RuleSeverity,
  file: string,
  line: number,
  message: string,
): RuleViolation {
  const rule = RULE_BY_ID.get(ruleId);
  return {
    ruleId,
    ruleName: rule?.name ?? ruleId,
    severity,
    file: normalizePath(file),
    line,
    message,
  };
}

function checkRoutesThin(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const allowedImports = new Set(['express', './service.js', './types.js']);

  for (const imp of collectModuleSpecifiers(sf)) {
    if (!allowedImports.has(imp.specifier)) {
      violations.push(
        makeViolation(
          'ARCH-001',
          'error',
          file,
          imp.line,
          `Route module imports disallowed dependency "${imp.specifier}". Allowed: express, ./service.js, ./types.js.`,
        ),
      );
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (node.expression.name.text === 'prepare' ||
        node.expression.name.text === 'exec' ||
        node.expression.name.text === 'randomUUID')
    ) {
      violations.push(
        makeViolation(
          'ARCH-001',
          'error',
          file,
          getLine(sf, node),
          `Route module calls ".${node.expression.name.text}()", violating thin-route separation.`,
        ),
      );
    }

    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'ValidationError' ||
        node.expression.text === 'NotFoundError' ||
        node.expression.text === 'AppError')
    ) {
      violations.push(
        makeViolation(
          'ARCH-001',
          'error',
          file,
          getLine(sf, node),
          `Route module instantiates ${node.expression.text}; domain errors belong in service/validation.`,
        ),
      );
    }

    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      SQL_LITERAL_PATTERN.test(node.text)
    ) {
      violations.push(
        makeViolation(
          'ARCH-001',
          'error',
          file,
          getLine(sf, node),
          'Route module contains inline SQL.',
        ),
      );
    }

    ts.forEachChild(node, visit);
  };
  visit(sf);
  return violations;
}

function checkServiceLayer(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const normalized = normalizePath(file);

  if (/^src\/.*service\.ts$/.test(normalized)) {
    const forbidden = ['express', 'node:sqlite', 'routes', 'db'];
    for (const imp of collectModuleSpecifiers(sf)) {
      if (
        forbidden.some((f) => imp.specifier === f || imp.specifier.includes(`/${f}`))
      ) {
        violations.push(
          makeViolation(
            'ARCH-002',
            'error',
            file,
            imp.line,
            `Service module imports transport/database dependency "${imp.specifier}".`,
          ),
        );
      }
    }

    const visit = (node: ts.Node): void => {
      if (
        (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
        SQL_LITERAL_PATTERN.test(node.text)
      ) {
        violations.push(
          makeViolation(
            'ARCH-002',
            'error',
            file,
            getLine(sf, node),
            'Service module contains inline SQL; SQL belongs in repository.ts.',
          ),
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  } else if (/^scripts\/[^/]+\.ts$/.test(normalized)) {
    for (const imp of collectModuleSpecifiers(sf)) {
      if (imp.specifier.includes('repository')) {
        violations.push(
          makeViolation(
            'ARCH-002',
            'warning',
            file,
            imp.line,
            `Script imports repository directly ("${imp.specifier}") instead of routing through IssueService.`,
          ),
        );
      }
    }
  }

  return violations;
}

function checkRepositoryOnlySql(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const forbidden = [
    'express',
    'routes',
    'service',
    'validation',
    'errors',
    'node:crypto',
  ];

  for (const imp of collectModuleSpecifiers(sf)) {
    if (
      forbidden.some(
        (f) =>
          imp.specifier === f ||
          imp.specifier.includes(`/${f}.js`) ||
          imp.specifier.includes(`/${f}`),
      )
    ) {
      violations.push(
        makeViolation(
          'ARCH-003',
          'error',
          file,
          imp.line,
          `Repository module imports disallowed layer/module "${imp.specifier}".`,
        ),
      );
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (node.expression.text === 'ValidationError' ||
        node.expression.text === 'NotFoundError' ||
        node.expression.text === 'AppError')
    ) {
      violations.push(
        makeViolation(
          'ARCH-003',
          'error',
          file,
          getLine(sf, node),
          `Repository throws domain error ${node.expression.text}; repositories should return null/boolean.`,
        ),
      );
    }

    if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'update') {
      const text = node.getText(sf);
      if (text.includes('this.findById(') && /\.\.\.existing\b/.test(text)) {
        violations.push(
          makeViolation(
            'ARCH-003',
            'warning',
            file,
            getLine(sf, node),
            'Repository update() performs read-modify-write merge (this.findById + object spread) rather than pure SQL persistence.',
          ),
        );
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
  return violations;
}

function checkValidationSeparate(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const normalized = normalizePath(file);

  if (/^src\/.*validation\.ts$/.test(normalized)) {
    const forbidden = [
      'express',
      'node:sqlite',
      'node:fs',
      'node:crypto',
      'db',
      'repository',
      'service',
      'routes',
    ];
    for (const imp of collectModuleSpecifiers(sf)) {
      if (
        forbidden.some((f) => imp.specifier === f || imp.specifier.includes(`/${f}`))
      ) {
        violations.push(
          makeViolation(
            'ARCH-004',
            'error',
            file,
            imp.line,
            `Validation module imports impure/cross-layer dependency "${imp.specifier}".`,
          ),
        );
      }
    }

    const visit = (node: ts.Node): void => {
      if (
        (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
        SQL_LITERAL_PATTERN.test(node.text)
      ) {
        violations.push(
          makeViolation(
            'ARCH-004',
            'error',
            file,
            getLine(sf, node),
            'Validation module contains inline SQL.',
          ),
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  } else if (/^src\/.*(?:routes|repository)\.ts$/.test(normalized)) {
    for (const imp of collectModuleSpecifiers(sf)) {
      if (imp.specifier.includes('validation')) {
        violations.push(
          makeViolation(
            'ARCH-004',
            'error',
            file,
            imp.line,
            `Layer "${normalized}" should not import validation directly; validation belongs at the service boundary.`,
          ),
        );
      }
    }
    const visit = (node: ts.Node): void => {
      if (
        (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) &&
        node.name &&
        ts.isIdentifier(node.name) &&
        /^validate[A-Z]/.test(node.name.text)
      ) {
        violations.push(
          makeViolation(
            'ARCH-004',
            'error',
            file,
            getLine(sf, node),
            `Validation function "${node.name.text}" declared outside validation.ts.`,
          ),
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  return violations;
}

function checkJsImportExtensions(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];
  for (const imp of collectModuleSpecifiers(sf)) {
    if (imp.specifier.startsWith('./') || imp.specifier.startsWith('../')) {
      if (!/\.(?:js|mjs|cjs|json)$/i.test(imp.specifier)) {
        violations.push(
          makeViolation(
            'ARCH-005',
            'error',
            file,
            imp.line,
            `Relative import "${imp.specifier}" must end with ".js" (NodeNext ESM resolution).`,
          ),
        );
      }
    }
  }
  return violations;
}

function isUntrustedExpression(expr: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(expr) || ts.isElementAccessExpression(expr)) {
    return true;
  }
  if (ts.isCallExpression(expr)) {
    return true;
  }
  if (ts.isIdentifier(expr) && UNTRUSTED_SQL_IDENTIFIERS.has(expr.text.toLowerCase())) {
    return true;
  }
  return false;
}

/**
 * Documented allowlist of SQL template interpolations that are safe by construction.
 * Key: repo-relative file path. Value: identifiers that may appear as `${identifier}` inside
 * `.prepare()` / `.exec()` templates in that file. Every entry must be built only from
 * static, code-owned fragments (never user input) and be reviewed before being added:
 * - `whereClause`: joins fixed condition strings that only use "?" placeholders.
 * - `orderBy`: looked up from the closed ORDER_BY constant map.
 * Any other interpolation (including calls and property access) is an ARCH-006 error.
 */
export const SQL_INTERPOLATION_ALLOWLIST: Readonly<Record<string, readonly string[]>> = {
  'src/issues/repository.ts': ['whereClause', 'orderBy'],
};

function isAllowlistedSqlInterpolation(file: string, expr: ts.Expression): boolean {
  if (!ts.isIdentifier(expr)) return false;
  const allowed = SQL_INTERPOLATION_ALLOWLIST[normalizePath(file)];
  return allowed?.includes(expr.text) ?? false;
}

function checkParameterisedSql(sf: ts.SourceFile, file: string): RuleViolation[] {
  const violations: RuleViolation[] = [];

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (node.expression.name.text === 'prepare' ||
        (node.expression.name.text === 'exec' &&
          /(?:^|\.)(?:db|database|sqlite|conn)$/i.test(node.expression.expression.getText(sf))))
    ) {
      const arg = node.arguments[0];
      if (!arg) {
        ts.forEachChild(node, visit);
        return;
      }

      if (ts.isBinaryExpression(arg) && arg.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        violations.push(
          makeViolation(
            'ARCH-006',
            'error',
            file,
            getLine(sf, arg),
            `SQL string concatenation inside .${node.expression.name.text}(); use "?" parameter placeholders.`,
          ),
        );
      } else if (ts.isTemplateExpression(arg)) {
        const callName = node.expression.name.text;
        for (const span of arg.templateSpans) {
          const exprText = span.expression.getText(sf);
          if (isAllowlistedSqlInterpolation(file, span.expression)) {
            continue;
          }
          const detail = isUntrustedExpression(span.expression)
            ? 'Dynamic expression'
            : 'Interpolation';
          violations.push(
            makeViolation(
              'ARCH-006',
              'error',
              file,
              getLine(sf, span.expression),
              `${detail} \${${exprText}} interpolated into .${callName}() SQL template; use "?" placeholders or add a reviewed entry to SQL_INTERPOLATION_ALLOWLIST.`,
            ),
          );
        }
      } else if (ts.isIdentifier(arg)) {
        violations.push(
          makeViolation(
            'ARCH-006',
            'warning',
            file,
            getLine(sf, arg),
            `Non-literal SQL variable "${arg.text}" passed to .${node.expression.name.text}().`,
          ),
        );
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
  return violations;
}

function isRuleApplicableToFile(ruleId: RuleId, normalizedPath: string): boolean {
  switch (ruleId) {
    case 'ARCH-001':
      return /^src\/.*routes\.ts$/.test(normalizedPath);
    case 'ARCH-002':
      return (
        /^src\/.*service\.ts$/.test(normalizedPath) ||
        /^scripts\/[^/]+\.ts$/.test(normalizedPath)
      );
    case 'ARCH-003':
      return /^src\/.*repository\.ts$/.test(normalizedPath);
    case 'ARCH-004':
      return (
        /^src\/.*validation\.ts$/.test(normalizedPath) ||
        /^src\/.*(?:routes|repository)\.ts$/.test(normalizedPath)
      );
    case 'ARCH-005':
      return /^(?:src|scripts|tests)\/.*\.ts$/.test(normalizedPath);
    case 'ARCH-006':
      return /^(?:src|scripts)\/.*\.ts$/.test(normalizedPath);
  }
}

/**
 * Evaluates a set of in-memory TypeScript files against all architecture policy-as-code rules.
 */
export function evaluateFiles(files: SourceInput[]): ComplianceReport {
  const parsed = files
    .map((f) => ({
      path: normalizePath(f.path),
      content: f.content,
    }))
    .filter((f) => f.path.endsWith('.ts') && !f.path.endsWith('.d.ts'))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => ({
      path: f.path,
      sf: parseSourceFile(f.path, f.content),
    }));

  const filesCheckedCount: Record<RuleId, number> = {
    'ARCH-001': 0,
    'ARCH-002': 0,
    'ARCH-003': 0,
    'ARCH-004': 0,
    'ARCH-005': 0,
    'ARCH-006': 0,
  };
  const violationsByRule: Record<RuleId, RuleViolation[]> = {
    'ARCH-001': [],
    'ARCH-002': [],
    'ARCH-003': [],
    'ARCH-004': [],
    'ARCH-005': [],
    'ARCH-006': [],
  };

  for (const item of parsed) {
    if (isRuleApplicableToFile('ARCH-001', item.path)) {
      filesCheckedCount['ARCH-001'] += 1;
      violationsByRule['ARCH-001'].push(...checkRoutesThin(item.sf, item.path));
    }
    if (isRuleApplicableToFile('ARCH-002', item.path)) {
      filesCheckedCount['ARCH-002'] += 1;
      violationsByRule['ARCH-002'].push(...checkServiceLayer(item.sf, item.path));
    }
    if (isRuleApplicableToFile('ARCH-003', item.path)) {
      filesCheckedCount['ARCH-003'] += 1;
      violationsByRule['ARCH-003'].push(...checkRepositoryOnlySql(item.sf, item.path));
    }
    if (isRuleApplicableToFile('ARCH-004', item.path)) {
      filesCheckedCount['ARCH-004'] += 1;
      violationsByRule['ARCH-004'].push(...checkValidationSeparate(item.sf, item.path));
    }
    if (isRuleApplicableToFile('ARCH-005', item.path)) {
      filesCheckedCount['ARCH-005'] += 1;
      violationsByRule['ARCH-005'].push(...checkJsImportExtensions(item.sf, item.path));
    }
    if (isRuleApplicableToFile('ARCH-006', item.path)) {
      filesCheckedCount['ARCH-006'] += 1;
      violationsByRule['ARCH-006'].push(...checkParameterisedSql(item.sf, item.path));
    }
  }

  const allViolations: RuleViolation[] = [];
  const rules: RuleReport[] = ARCHITECTURE_RULES.map((def) => {
    const violations = violationsByRule[def.id];
    const errorCount = violations.filter((v) => v.severity === 'error').length;
    const warningCount = violations.filter((v) => v.severity === 'warning').length;
    const status: 'pass' | 'warn' | 'fail' =
      errorCount > 0 ? 'fail' : warningCount > 0 ? 'warn' : 'pass';
    allViolations.push(...violations);
    return {
      ruleId: def.id,
      name: def.name,
      title: def.title,
      status,
      errorCount,
      warningCount,
      filesChecked: filesCheckedCount[def.id],
      violations,
    };
  });

  const errorCount = allViolations.filter((v) => v.severity === 'error').length;
  const warningCount = allViolations.filter((v) => v.severity === 'warning').length;

  return {
    generatedAt: new Date().toISOString(),
    passed: errorCount === 0,
    summary: {
      totalRules: rules.length,
      passedRules: rules.filter((r) => r.status === 'pass').length,
      warnedRules: rules.filter((r) => r.status === 'warn').length,
      failedRules: rules.filter((r) => r.status === 'fail').length,
      totalFilesChecked: parsed.length,
      errorCount,
      warningCount,
    },
    rules,
    violations: allViolations,
  };
}

/**
 * Collects TypeScript files under `src/`, `scripts/`, and `tests/` from disk.
 */
export function collectComplianceTargetFiles(
  rootDir = process.cwd(),
  onlyFiles?: string[],
): SourceInput[] {
  const inputs: SourceInput[] = [];
  if (onlyFiles) {
    for (const rel of onlyFiles) {
      const normalized = normalizePath(rel);
      if (!/^(?:src|scripts|tests)\/.*\.ts$/.test(normalized) || normalized.endsWith('.d.ts')) {
        continue;
      }
      const abs = path.resolve(rootDir, normalized);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        inputs.push({ path: normalized, content: fs.readFileSync(abs, 'utf8') });
      }
    }
    return inputs;
  }

  const walk = (absDir: string): void => {
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
        const rel = normalizePath(path.relative(rootDir, full));
        inputs.push({ path: rel, content: fs.readFileSync(full, 'utf8') });
      }
    }
  };

  for (const dir of ['src', 'scripts', 'tests']) {
    walk(path.resolve(rootDir, dir));
  }
  return inputs.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Evaluates repository files on disk against all architecture policy-as-code rules.
 */
export function evaluateDirectory(
  rootDir = process.cwd(),
  onlyFiles?: string[],
): ComplianceReport {
  return evaluateFiles(collectComplianceTargetFiles(rootDir, onlyFiles));
}

/**
 * Formats a ComplianceReport as Markdown with per-rule pass/warn/fail table and findings.
 */
export function formatComplianceMarkdown(report: ComplianceReport): string {
  const lines: string[] = [
    '# Architecture Compliance Report',
    '',
    `- **Generated:** ${report.generatedAt}`,
    `- **Verdict:** **${report.passed ? 'PASSED' : 'FAILED'}**`,
    `- **Files Checked:** ${report.summary.totalFilesChecked}`,
    `- **Rules:** ${report.summary.passedRules} passed, ${report.summary.warnedRules} warned, ${report.summary.failedRules} failed (${report.summary.totalRules} total)`,
    `- **Findings:** ${report.summary.errorCount} error(s), ${report.summary.warningCount} warning(s)`,
    '',
    '## Per-Rule Results',
    '',
    '| Rule ID | Rule Name | Status | Files Checked | Errors | Warnings |',
    '| --- | --- | --- | ---: | ---: | ---: |',
  ];

  for (const r of report.rules) {
    lines.push(
      `| ${r.ruleId} | ${r.title} (\`${r.name}\`) | ${r.status.toUpperCase()} | ${r.filesChecked} | ${r.errorCount} | ${r.warningCount} |`,
    );
  }

  lines.push('', '## Findings', '');
  if (report.violations.length === 0) {
    lines.push('No architecture violations detected.');
  } else {
    for (const v of report.violations) {
      lines.push(
        `- **[${v.severity.toUpperCase()}] ${v.ruleId} (${v.ruleName})** \`${v.file}:${v.line}\` — ${v.message}`,
      );
    }
  }

  return `${lines.join('\n')}\n`;
}
