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

  describe('sorting by priority', () => {
    const make = (
      id: string,
      priority: Issue['priority'],
      createdAt: string,
      status: Issue['status'] = 'open',
    ): Issue => ({ id, title: `Issue ${id}`, description: '', status, priority, createdAt });

    it('sorts issues by priority high, medium, low with newest first within each priority', () => {
      repository.create(make('l1', 'low', '2026-01-01T10:00:00.000Z'));
      repository.create(make('m1', 'medium', '2026-01-01T09:00:00.000Z'));
      repository.create(make('h1', 'high', '2026-01-01T08:00:00.000Z'));
      repository.create(make('h2', 'high', '2026-01-01T11:00:00.000Z'));
      repository.create(make('m2', 'medium', '2026-01-01T12:00:00.000Z'));
      repository.create(make('l2', 'low', '2026-01-01T13:00:00.000Z'));

      expect(repository.findAll({ sort: 'priority' }).map((i) => i.id)).toEqual([
        'h2',
        'h1',
        'm2',
        'm1',
        'l2',
        'l1',
      ]);
    });

    it('breaks ties for identical createdAt and priority deterministically by rowid DESC', () => {
      const ts = '2026-01-01T10:00:00.000Z';
      repository.create(make('a', 'high', ts));
      repository.create(make('b', 'high', ts));
      repository.create(make('c', 'high', ts));

      expect(repository.findAll({ sort: 'priority' }).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    });

    it('combines sort=priority with status and priority filters', () => {
      repository.create(make('o-low', 'low', '2026-01-01T10:00:00.000Z', 'open'));
      repository.create(make('o-high-old', 'high', '2026-01-01T08:00:00.000Z', 'open'));
      repository.create(make('o-high-new', 'high', '2026-01-01T12:00:00.000Z', 'open'));
      repository.create(make('c-high', 'high', '2026-01-01T13:00:00.000Z', 'closed'));
      repository.create(make('o-med', 'medium', '2026-01-01T11:00:00.000Z', 'open'));

      expect(
        repository.findAll({ sort: 'priority', status: 'open' }).map((i) => i.id),
      ).toEqual(['o-high-new', 'o-high-old', 'o-med', 'o-low']);
      expect(
        repository.findAll({ sort: 'priority', priority: 'high' }).map((i) => i.id),
      ).toEqual(['c-high', 'o-high-new', 'o-high-old']);
      expect(
        repository
          .findAll({ sort: 'priority', status: 'open', priority: 'high' })
          .map((i) => i.id),
      ).toEqual(['o-high-new', 'o-high-old']);
    });

    it('keeps default ordering (createdAt desc) when sort is not provided', () => {
      repository.create(make('h-old', 'high', '2026-01-01T08:00:00.000Z'));
      repository.create(make('l-new', 'low', '2026-01-01T12:00:00.000Z'));
      repository.create(make('m-mid', 'medium', '2026-01-01T10:00:00.000Z'));

      expect(repository.findAll().map((i) => i.id)).toEqual(['l-new', 'm-mid', 'h-old']);
      expect(repository.findAll({}).map((i) => i.id)).toEqual(['l-new', 'm-mid', 'h-old']);
    });
  });

  describe('search filtering and wildcard escaping', () => {
    it('matches case-insensitively against title or description', () => {
      repository.create({
        id: '1',
        title: 'Login redirect fails',
        description: 'OAuth callback returns 500',
        status: 'open',
        priority: 'high',
        createdAt: '2026-01-01T10:00:00.000Z',
      });
      repository.create({
        id: '2',
        title: 'Sidebar alignment',
        description: 'Occurs on login screen',
        status: 'closed',
        priority: 'low',
        createdAt: '2026-01-02T10:00:00.000Z',
      });
      repository.create({
        id: '3',
        title: 'Unrelated bug',
        description: 'Nothing to see here',
        status: 'open',
        priority: 'medium',
        createdAt: '2026-01-03T10:00:00.000Z',
      });

      expect(repository.findAll({ search: 'LOGIN' }).map((i) => i.id)).toEqual(['2', '1']);
      expect(repository.findAll({ search: 'oauth' }).map((i) => i.id)).toEqual(['1']);
      expect(
        repository.findAll({ search: 'login', status: 'open', priority: 'high' }).map((i) => i.id),
      ).toEqual(['1']);
    });

    it('escapes %, _, and \\ wildcards so literal characters are matched', () => {
      repository.create({
        id: 'pct',
        title: '100% CPU spike',
        description: 'Occurs under load',
        status: 'open',
        priority: 'high',
        createdAt: '2026-01-01T10:00:00.000Z',
      });
      repository.create({
        id: 'under',
        title: 'user_id missing',
        description: 'Payload issue',
        status: 'open',
        priority: 'medium',
        createdAt: '2026-01-02T10:00:00.000Z',
      });
      repository.create({
        id: 'slash',
        title: 'Windows C:\\temp path',
        description: 'Path separator',
        status: 'open',
        priority: 'low',
        createdAt: '2026-01-03T10:00:00.000Z',
      });
      repository.create({
        id: 'plain',
        title: 'Normal issue',
        description: 'No special chars',
        status: 'open',
        priority: 'low',
        createdAt: '2026-01-04T10:00:00.000Z',
      });

      expect(repository.findAll({ search: '%' }).map((i) => i.id)).toEqual(['pct']);
      expect(repository.findAll({ search: '_' }).map((i) => i.id)).toEqual(['under']);
      expect(repository.findAll({ search: '\\' }).map((i) => i.id)).toEqual(['slash']);
    });
  });

  describe('getSummary', () => {
    it('returns zeroes when no issues exist', () => {
      expect(repository.getSummary()).toEqual({ total: 0, open: 0, closed: 0 });
    });

    it('returns full-dataset counts where total includes in_progress', () => {
      const make = (id: string, status: Issue['status']): Issue => ({
        id,
        title: `Issue ${id}`,
        description: '',
        status,
        priority: 'medium',
        createdAt: '2026-01-01T10:00:00.000Z',
      });

      repository.create(make('1', 'open'));
      repository.create(make('2', 'open'));
      repository.create(make('3', 'in_progress'));
      repository.create(make('4', 'closed'));

      expect(repository.getSummary()).toEqual({ total: 4, open: 2, closed: 1 });
    });
  });
});
