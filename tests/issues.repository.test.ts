import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db.js';
import { IssueRepository } from '../src/issues/repository.js';
import type { Issue } from '../src/issues/types.js';

describe('IssueRepository', () => {
  let db: DatabaseSync;
  let repository: IssueRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    repository = new IssueRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates and retrieves an issue by id', () => {
    const issue: Issue = {
      id: 'issue-1',
      title: 'Fix login bug',
      description: 'Users cannot log in with SSO',
      status: 'open',
      priority: 'high',
      createdAt: '2026-01-01T10:00:00.000Z',
    };

    const created = repository.create(issue);
    expect(created).toEqual(issue);

    const found = repository.findById('issue-1');
    expect(found).toEqual(issue);
  });

  it('returns null when issue id does not exist', () => {
    expect(repository.findById('missing-id')).toBeNull();
  });

  it('lists all issues ordered by createdAt descending', () => {
    const older: Issue = {
      id: 'issue-old',
      title: 'Older issue',
      description: '',
      status: 'open',
      priority: 'low',
      createdAt: '2026-01-01T08:00:00.000Z',
    };
    const newer: Issue = {
      id: 'issue-new',
      title: 'Newer issue',
      description: '',
      status: 'in_progress',
      priority: 'high',
      createdAt: '2026-01-01T12:00:00.000Z',
    };

    repository.create(older);
    repository.create(newer);

    const all = repository.findAll();
    expect(all.map((i) => i.id)).toEqual(['issue-new', 'issue-old']);
  });

  it('updates an existing issue partially and returns null for missing id', () => {
    repository.create({
      id: 'issue-1',
      title: 'Initial title',
      description: 'Initial description',
      status: 'open',
      priority: 'medium',
      createdAt: '2026-01-01T10:00:00.000Z',
    });

    const updated = repository.update('issue-1', {
      status: 'closed',
      priority: 'low',
    });

    expect(updated).toEqual({
      id: 'issue-1',
      title: 'Initial title',
      description: 'Initial description',
      status: 'closed',
      priority: 'low',
      createdAt: '2026-01-01T10:00:00.000Z',
    });

    expect(repository.update('missing-id', { status: 'closed' })).toBeNull();
  });

  it('deletes an issue by id and returns boolean', () => {
    repository.create({
      id: 'issue-1',
      title: 'To delete',
      description: '',
      status: 'open',
      priority: 'low',
      createdAt: '2026-01-01T10:00:00.000Z',
    });

    expect(repository.delete('issue-1')).toBe(true);
    expect(repository.findById('issue-1')).toBeNull();
    expect(repository.delete('issue-1')).toBe(false);
  });

  it('filters issues by status, priority, and both', () => {
    repository.create({
      id: 'i1',
      title: 'Open low',
      description: '',
      status: 'open',
      priority: 'low',
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    repository.create({
      id: 'i2',
      title: 'Open high',
      description: '',
      status: 'open',
      priority: 'high',
      createdAt: '2026-01-01T11:00:00.000Z',
    });
    repository.create({
      id: 'i3',
      title: 'Closed high',
      description: '',
      status: 'closed',
      priority: 'high',
      createdAt: '2026-01-01T12:00:00.000Z',
    });

    expect(repository.findAll({ status: 'open' }).map((i) => i.id)).toEqual(['i2', 'i1']);
    expect(repository.findAll({ priority: 'high' }).map((i) => i.id)).toEqual(['i3', 'i2']);
    expect(repository.findAll({ status: 'open', priority: 'high' }).map((i) => i.id)).toEqual([
      'i2',
    ]);
  });
});
