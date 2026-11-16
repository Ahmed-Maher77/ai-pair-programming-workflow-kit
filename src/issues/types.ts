export const ISSUE_STATUSES = ['open', 'in_progress', 'closed'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const ISSUE_PRIORITIES = ['low', 'medium', 'high'] as const;
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const ISSUE_SORTS = ['priority'] as const;
export type IssueSort = (typeof ISSUE_SORTS)[number];

/**
 * Core Issue domain entity.
 */
export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  createdAt: string;
}

/**
 * Validated payload for creating a new issue.
 */
export interface CreateIssueInput {
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
}

/**
 * Validated payload for partially updating an existing issue.
 */
export interface UpdateIssueInput {
  title?: string;
  description?: string;
  status?: IssueStatus;
  priority?: IssuePriority;
}

/**
 * Validated filter parameters for listing issues.
 */
export interface IssueFilter {
  status?: IssueStatus;
  priority?: IssuePriority;
  sort?: IssueSort;
  search?: string;
}

/**
 * Full-dataset issue count summary.
 * `total` includes all statuses (`open`, `in_progress`, `closed`).
 */
export interface IssueSummary {
  total: number;
  open: number;
  closed: number;
}
