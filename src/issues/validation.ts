import { ValidationError } from '../errors.js';
import {
  ISSUE_PRIORITIES,
  ISSUE_SORTS,
  ISSUE_STATUSES,
  type CreateIssueInput,
  type IssueFilter,
  type IssuePriority,
  type IssueSort,
  type IssueStatus,
  type UpdateIssueInput,
} from './types.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateTitle(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ValidationError('Field "title" must be a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 120) {
    throw new ValidationError(
      'Field "title" must be between 3 and 120 characters after trimming.',
    );
  }
  return trimmed;
}

function validateDescription(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ValidationError('Field "description" must be a string.');
  }
  return value;
}

function validateStatus(value: unknown): IssueStatus {
  if (typeof value !== 'string' || !ISSUE_STATUSES.includes(value as IssueStatus)) {
    throw new ValidationError(
      `Field "status" must be one of: ${ISSUE_STATUSES.join(', ')}.`,
    );
  }
  return value as IssueStatus;
}

function validatePriority(value: unknown): IssuePriority {
  if (typeof value !== 'string' || !ISSUE_PRIORITIES.includes(value as IssuePriority)) {
    throw new ValidationError(
      `Field "priority" must be one of: ${ISSUE_PRIORITIES.join(', ')}.`,
    );
  }
  return value as IssuePriority;
}

function validateSort(value: unknown): IssueSort {
  if (typeof value !== 'string' || !ISSUE_SORTS.includes(value as IssueSort)) {
    throw new ValidationError(
      `Field "sort" must be one of: ${ISSUE_SORTS.join(', ')}.`,
    );
  }
  return value as IssueSort;
}

const MAX_SEARCH_LENGTH = 200;

function validateSearch(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    throw new ValidationError('Field "search" must be a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.length > MAX_SEARCH_LENGTH) {
    throw new ValidationError(
      `Field "search" must be at most ${MAX_SEARCH_LENGTH} characters after trimming.`,
    );
  }
  return trimmed;
}

/**
 * Validates and normalizes input for creating an issue.
 */
export function validateCreateIssueInput(raw: unknown): CreateIssueInput {
  if (!isPlainObject(raw)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const title = validateTitle(raw.title);
  const description =
    raw.description === undefined ? '' : validateDescription(raw.description);
  const status = raw.status === undefined ? 'open' : validateStatus(raw.status);
  const priority =
    raw.priority === undefined ? 'medium' : validatePriority(raw.priority);

  return { title, description, status, priority };
}

/**
 * Validates and normalizes input for updating an existing issue.
 */
export function validateUpdateIssueInput(raw: unknown): UpdateIssueInput {
  if (!isPlainObject(raw)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const update: UpdateIssueInput = {};

  if (raw.title !== undefined) {
    update.title = validateTitle(raw.title);
  }
  if (raw.description !== undefined) {
    update.description = validateDescription(raw.description);
  }
  if (raw.status !== undefined) {
    update.status = validateStatus(raw.status);
  }
  if (raw.priority !== undefined) {
    update.priority = validatePriority(raw.priority);
  }

  if (Object.keys(update).length === 0) {
    throw new ValidationError(
      'At least one updatable field (title, description, status, priority) must be provided.',
    );
  }

  return update;
}

/**
 * Validates and normalizes query parameters for filtering issues.
 */
export function validateIssueFilter(raw: unknown): IssueFilter {
  if (!isPlainObject(raw)) {
    return {};
  }

  const filter: IssueFilter = {};
  if (raw.status !== undefined) {
    filter.status = validateStatus(raw.status);
  }
  if (raw.priority !== undefined) {
    filter.priority = validatePriority(raw.priority);
  }
  if (raw.sort !== undefined) {
    filter.sort = validateSort(raw.sort);
  }
  if (raw.search !== undefined) {
    const search = validateSearch(raw.search);
    if (search !== undefined) {
      filter.search = search;
    }
  }
  return filter;
}
