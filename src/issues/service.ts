import crypto from 'node:crypto';
import { NotFoundError } from '../errors.js';
import type { IssueRepository } from './repository.js';
import type { Issue, IssueSummary } from './types.js';
import {
  validateCreateIssueInput,
  validateIssueFilter,
  validateUpdateIssueInput,
} from './validation.js';

/**
 * Application service encapsulating issue business rules and validation.
 */
export class IssueService {
  constructor(private readonly repository: IssueRepository) {}

  createIssue(rawInput: unknown): Issue {
    const input = validateCreateIssueInput(rawInput);
    const issue: Issue = {
      id: crypto.randomUUID(),
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      createdAt: new Date().toISOString(),
    };
    return this.repository.create(issue);
  }

  listIssues(rawFilter?: unknown): Issue[] {
    const filter = validateIssueFilter(rawFilter);
    return this.repository.findAll(filter);
  }

  /**
   * Returns full-dataset issue counts ignoring any active filters:
   * `total` includes `open`, `in_progress`, and `closed`; `open` counts `status = 'open'`;
   * `closed` counts `status = 'closed'`.
   */
  getSummary(): IssueSummary {
    return this.repository.getSummary();
  }

  getIssueById(id: string): Issue {
    const issue = this.repository.findById(id);
    if (!issue) {
      throw new NotFoundError(`Issue with id "${id}" was not found.`);
    }
    return issue;
  }

  updateIssue(id: string, rawInput: unknown): Issue {
    const input = validateUpdateIssueInput(rawInput);
    const updated = this.repository.update(id, input);
    if (!updated) {
      throw new NotFoundError(`Issue with id "${id}" was not found.`);
    }
    return updated;
  }

  deleteIssue(id: string): void {
    const deleted = this.repository.delete(id);
    if (!deleted) {
      throw new NotFoundError(`Issue with id "${id}" was not found.`);
    }
  }
}
