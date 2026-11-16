export type IssueStatus = 'open' | 'in_progress' | 'closed';
export type IssuePriority = 'low' | 'medium' | 'high';
export type IssueSort = 'priority';

export interface Issue {
  id: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  createdAt: string;
}

export interface IssueSummary {
  total: number;
  open: number;
  closed: number;
}

export interface IssueQueryParams {
  search?: string;
  status?: IssueStatus;
  priority?: IssuePriority;
  sort?: IssueSort;
}

export interface CreateIssuePayload {
  title: string;
  description: string;
  priority: IssuePriority;
}

export interface UpdateIssuePayload {
  status?: IssueStatus;
  priority?: IssuePriority;
}

export const STATUS_LABELS: Record<IssueStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  closed: 'Closed',
};

export const PRIORITY_LABELS: Record<IssuePriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};
