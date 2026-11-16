import type { DatabaseSync } from 'node:sqlite';
import type {
  Issue,
  IssueFilter,
  IssuePriority,
  IssueSort,
  IssueStatus,
  IssueSummary,
  UpdateIssueInput,
} from './types.js';

/**
 * Fixed ORDER BY fragments keyed by the validated sort enum.
 * User input is never interpolated into SQL.
 */
const ORDER_BY: Record<IssueSort | 'default', string> = {
  default: 'created_at DESC, rowid DESC',
  priority:
    "CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END ASC, created_at DESC, rowid DESC",
};

interface IssueRow {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  created_at: string;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function mapRowToIssue(row: IssueRow): Issue {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    createdAt: row.created_at,
  };
}

/**
 * SQLite-backed persistence repository for issues.
 */
export class IssueRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(issue: Issue): Issue {
    const stmt = this.db.prepare(`
      INSERT INTO issues (id, title, description, status, priority, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      issue.id,
      issue.title,
      issue.description,
      issue.status,
      issue.priority,
      issue.createdAt,
    );
    return issue;
  }

  /**
   * Returns issues matching optional status/priority filters.
   * Default order is createdAt descending; `sort: 'priority'` orders high, medium, low,
   * newest first within the same priority.
   */
  findAll(filter: IssueFilter = {}): Issue[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filter.status !== undefined) {
      conditions.push('status = ?');
      params.push(filter.status);
    }
    if (filter.priority !== undefined) {
      conditions.push('priority = ?');
      params.push(filter.priority);
    }
    if (filter.search !== undefined) {
      const pattern = `%${escapeLikePattern(filter.search)}%`;
      conditions.push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const orderBy = ORDER_BY[filter.sort ?? 'default'];
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(`
      SELECT id, title, description, status, priority, created_at
      FROM issues
      ${whereClause}
      ORDER BY ${orderBy}
    `);
    const rows = stmt.all(...params) as unknown as IssueRow[];
    return rows.map(mapRowToIssue);
  }

  /**
   * Computes summary counts across the entire `issues` table (ignoring any list filters):
   * - `total`: count of all issues regardless of status (`open`, `in_progress`, and `closed`).
   * - `open`: count of issues with `status = 'open'`.
   * - `closed`: count of issues with `status = 'closed'`.
   */
  getSummary(): IssueSummary {
    const stmt = this.db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed
      FROM issues
    `);
    const row = stmt.get() as
      | { total: number; open: number | null; closed: number | null }
      | undefined;
    return {
      total: Number(row?.total ?? 0),
      open: Number(row?.open ?? 0),
      closed: Number(row?.closed ?? 0),
    };
  }

  findById(id: string): Issue | null {
    const stmt = this.db.prepare(`
      SELECT id, title, description, status, priority, created_at
      FROM issues
      WHERE id = ?
    `);
    const row = stmt.get(id) as unknown as IssueRow | undefined;
    return row ? mapRowToIssue(row) : null;
  }

  update(id: string, fields: UpdateIssueInput): Issue | null {
    const existing = this.findById(id);
    if (!existing) {
      return null;
    }

    const updated: Issue = {
      ...existing,
      ...(fields.title !== undefined ? { title: fields.title } : {}),
      ...(fields.description !== undefined ? { description: fields.description } : {}),
      ...(fields.status !== undefined ? { status: fields.status } : {}),
      ...(fields.priority !== undefined ? { priority: fields.priority } : {}),
    };

    const stmt = this.db.prepare(`
      UPDATE issues
      SET title = ?, description = ?, status = ?, priority = ?
      WHERE id = ?
    `);
    stmt.run(
      updated.title,
      updated.description,
      updated.status,
      updated.priority,
      id,
    );

    return updated;
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM issues WHERE id = ?`);
    const result = stmt.run(id);
    return Number(result.changes) > 0;
  }
}
