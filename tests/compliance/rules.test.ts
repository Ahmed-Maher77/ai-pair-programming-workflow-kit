import { describe, expect, it } from 'vitest';
import { parseDiffAddedLines } from '../../scripts/compliance/check-diff.js';
import {
  ARCHITECTURE_RULES,
  evaluateDirectory,
  evaluateFiles,
  formatComplianceMarkdown,
} from '../../scripts/compliance/rules.js';

describe('Architecture policy-as-code rules', () => {
  it('defines all six expected architecture rules', () => {
    expect(ARCHITECTURE_RULES.map((r) => r.id)).toEqual([
      'ARCH-001',
      'ARCH-002',
      'ARCH-003',
      'ARCH-004',
      'ARCH-005',
      'ARCH-006',
    ]);
  });

  it('passes clean layered TypeScript modules', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/types.ts',
        content: 'export interface Issue { id: string; }\n',
      },
      {
        path: 'src/issues/validation.ts',
        content: [
          "import { ValidationError } from '../errors.js';",
          'export function validateId(id: string): string {',
          '  if (!id) throw new ValidationError("Missing id");',
          '  return id;',
          '}',
        ].join('\n'),
      },
      {
        path: 'src/issues/repository.ts',
        content: [
          "import type { DatabaseSync } from 'node:sqlite';",
          "import type { Issue } from './types.js';",
          'export class IssueRepository {',
          '  constructor(private readonly db: DatabaseSync) {}',
          '  findById(id: string): Issue | null {',
          '    return (this.db.prepare("SELECT id FROM issues WHERE id = ?").get(id) as Issue | undefined) ?? null;',
          '  }',
          '}',
        ].join('\n'),
      },
      {
        path: 'src/issues/service.ts',
        content: [
          "import type { IssueRepository } from './repository.js';",
          "import { validateId } from './validation.js';",
          'export class IssueService {',
          '  constructor(private readonly repo: IssueRepository) {}',
          '  get(id: string) { return this.repo.findById(validateId(id)); }',
          '}',
        ].join('\n'),
      },
      {
        path: 'src/issues/routes.ts',
        content: [
          "import { Router } from 'express';",
          "import type { IssueService } from './service.js';",
          'export function createRouter(service: IssueService): Router {',
          '  const router = Router();',
          '  router.get("/:id", (req, res) => res.json(service.get(req.params.id)));',
          '  return router;',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(true);
    expect(report.summary.errorCount).toBe(0);
    expect(report.summary.warningCount).toBe(0);
  });

  it('catches ARCH-001 routes-thin violations', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/routes.ts',
        content: [
          "import { Router } from 'express';",
          "import { IssueRepository } from './repository.js';",
          'export function bad(db: { prepare: (s: string) => void }): Router {',
          '  db.prepare("SELECT * FROM issues");',
          '  return Router();',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    expect(report.violations.some((v) => v.ruleId === 'ARCH-001')).toBe(true);
  });

  it('catches ARCH-002 service layer violations', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/service.ts',
        content: [
          "import type { DatabaseSync } from 'node:sqlite';",
          'export class BadService {',
          '  constructor(private readonly db: DatabaseSync) {}',
          '  list() { return "SELECT id FROM issues"; }',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    expect(report.violations.some((v) => v.ruleId === 'ARCH-002' && v.severity === 'error')).toBe(
      true,
    );
  });

  it('catches ARCH-003 repository layer violations', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/repository.ts',
        content: [
          "import { NotFoundError } from '../errors.js';",
          'export class BadRepo {',
          '  fail(): never { throw new NotFoundError("nope"); }',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    expect(report.violations.some((v) => v.ruleId === 'ARCH-003' && v.severity === 'error')).toBe(
      true,
    );
  });

  it('catches ARCH-004 validation separation violations', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/validation.ts',
        content: [
          "import type { DatabaseSync } from 'node:sqlite';",
          'export function check(db: DatabaseSync): boolean { return Boolean(db); }',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    expect(report.violations.some((v) => v.ruleId === 'ARCH-004')).toBe(true);
  });

  it('catches ARCH-005 missing .js import extension', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/service.ts',
        content: "import type { Issue } from './types';\nexport type X = Issue;\n",
      },
    ]);

    expect(report.passed).toBe(false);
    expect(report.violations.some((v) => v.ruleId === 'ARCH-005')).toBe(true);
  });

  it('catches ARCH-006 unparameterised SQL concatenation and untrusted interpolation', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/repository.ts',
        content: [
          'export class Repo {',
          '  badConcat(db: { prepare: (q: string) => void }, id: string) {',
          '    db.prepare("SELECT * FROM issues WHERE id = " + id);',
          '  }',
          '  badTemplate(db: { prepare: (q: string) => void }, filter: { status: string }) {',
          '    db.prepare(`SELECT * FROM issues WHERE status = ${filter.status}`);',
          '  }',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    const arch006 = report.violations.filter(
      (v) => v.ruleId === 'ARCH-006' && v.severity === 'error',
    );
    expect(arch006).toHaveLength(2);
  });

  it('flags any interpolation in a .prepare() SQL template as an ARCH-006 error unless allowlisted', () => {
    const report = evaluateFiles([
      {
        path: 'src/issues/service.ts',
        content: [
          'export function bad(db: { prepare: (q: string) => void }, userId: string) {',
          '  db.prepare(`SELECT * FROM t WHERE id = ${userId}`);',
          '}',
        ].join('\n'),
      },
      {
        path: 'src/issues/repository.ts',
        content: [
          'export function ok(db: { prepare: (q: string) => void }, whereClause: string, orderBy: string) {',
          '  db.prepare(`SELECT * FROM t ${whereClause} ORDER BY ${orderBy}`);',
          '  db.prepare(`SELECT * FROM t ${orderBy.toLowerCase()}`);',
          '  db.prepare(`SELECT * FROM t WHERE x = ${whereClause} AND y = ${other}`);',
          '}',
        ].join('\n'),
      },
    ]);

    const errors = report.violations.filter(
      (v) => v.ruleId === 'ARCH-006' && v.severity === 'error',
    );
    expect(report.violations.some((v) => v.ruleId === 'ARCH-006' && v.severity === 'warning')).toBe(false);
    expect(errors.map((v) => [v.file, v.line])).toEqual([
      ['src/issues/repository.ts', 3],
      ['src/issues/repository.ts', 4],
      ['src/issues/service.ts', 2],
    ]);
    expect(report.passed).toBe(false);
  });

  it('ignores RegExp.exec() calls in ARCH-006 while catching db.exec() concatenation', () => {
    const report = evaluateFiles([
      {
        path: 'scripts/helper.ts',
        content: [
          'const re = /a+/g;',
          'export function parse(text: string) { return re.exec(text); }',
          'export function badExec(db: { exec: (q: string) => void }, tbl: string) {',
          '  db.exec("DROP TABLE " + tbl);',
          '}',
        ].join('\n'),
      },
    ]);

    expect(report.passed).toBe(false);
    const arch006 = report.violations.filter((v) => v.ruleId === 'ARCH-006');
    expect(arch006).toHaveLength(1);
    expect(arch006[0]?.line).toBe(4);
  });

  it('evaluates current repository with zero errors and formats Markdown report', () => {
    const report = evaluateDirectory();
    expect(report.passed).toBe(true);
    expect(report.summary.errorCount).toBe(0);
    const md = formatComplianceMarkdown(report);
    expect(md).toContain('# Architecture Compliance Report');
    expect(md).toContain('ARCH-001');
    expect(md).toContain('ARCH-006');
  }, 30000);

  it('parses unified diff added line numbers accurately', () => {
    const diff = [
      'diff --git a/src/issues/routes.ts b/src/issues/routes.ts',
      '--- a/src/issues/routes.ts',
      '+++ b/src/issues/routes.ts',
      '@@ -1,0 +2,2 @@',
      '+import { IssueRepository } from "./repository.js";',
      '+const x = 1;',
    ].join('\n');

    const map = parseDiffAddedLines(diff);
    expect(Array.from(map.get('src/issues/routes.ts') ?? [])).toEqual([2, 3]);
  });
});
