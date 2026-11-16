import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';

describe('Issues API', () => {
  let db: DatabaseSync;
  let app: Express;

  beforeEach(() => {
    db = openDatabase(':memory:');
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
  });

  describe('POST /issues', () => {
    it('creates an issue with default status and priority', async () => {
      const res = await request(app)
        .post('/issues')
        .send({ title: 'Implement health check' });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: 'Implement health check',
        description: '',
        status: 'open',
        priority: 'medium',
      });
      expect(typeof res.body.id).toBe('string');
      expect(typeof res.body.createdAt).toBe('string');
    });

    it('creates an issue with explicit fields', async () => {
      const res = await request(app).post('/issues').send({
        title: 'Database backup',
        description: 'Automate nightly SQLite backup',
        status: 'in_progress',
        priority: 'high',
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        title: 'Database backup',
        description: 'Automate nightly SQLite backup',
        status: 'in_progress',
        priority: 'high',
      });
    });

    it('returns 400 when title is missing or empty', async () => {
      const res = await request(app).post('/issues').send({ title: '   ' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: expect.any(String),
        },
      });
    });

    it('trims title and enforces 3-120 character length bounds', async () => {
      const tooShort = await request(app).post('/issues').send({ title: '  ab  ' });
      expect(tooShort.status).toBe(400);
      expect(tooShort.body.error.code).toBe('VALIDATION_ERROR');

      const tooLong = await request(app)
        .post('/issues')
        .send({ title: 'a'.repeat(121) });
      expect(tooLong.status).toBe(400);
      expect(tooLong.body.error.code).toBe('VALIDATION_ERROR');

      const exactMin = await request(app).post('/issues').send({ title: '  abc  ' });
      expect(exactMin.status).toBe(201);
      expect(exactMin.body.title).toBe('abc');

      const exactMax = await request(app)
        .post('/issues')
        .send({ title: 'x'.repeat(120) });
      expect(exactMax.status).toBe(201);
      expect(exactMax.body.title).toBe('x'.repeat(120));
    });

    it('returns 400 when status or priority is invalid', async () => {
      const badStatus = await request(app)
        .post('/issues')
        .send({ title: 'Valid title', status: 'archived' });
      expect(badStatus.status).toBe(400);
      expect(badStatus.body.error.code).toBe('VALIDATION_ERROR');

      const badPriority = await request(app)
        .post('/issues')
        .send({ title: 'Valid title', priority: 'urgent' });
      expect(badPriority.status).toBe(400);
      expect(badPriority.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 on malformed JSON body', async () => {
      const res = await request(app)
        .post('/issues')
        .set('Content-Type', 'application/json')
        .send('{"title": ');

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        },
      });
    });
  });

  describe('GET /issues', () => {
    it('returns an empty list initially', async () => {
      const res = await request(app).get('/issues');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('returns all issues ordered by createdAt descending', async () => {
      const first = await request(app)
        .post('/issues')
        .send({ title: 'First issue' });
      const second = await request(app)
        .post('/issues')
        .send({ title: 'Second issue' });

      const res = await request(app).get('/issues');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].id).toBe(second.body.id);
      expect(res.body[1].id).toBe(first.body.id);
    });

    it('filters issues by status, priority, or both', async () => {
      await request(app).post('/issues').send({
        title: 'Open low',
        status: 'open',
        priority: 'low',
      });
      await request(app).post('/issues').send({
        title: 'Open high',
        status: 'open',
        priority: 'high',
      });
      await request(app).post('/issues').send({
        title: 'In progress high',
        status: 'in_progress',
        priority: 'high',
      });

      const byStatus = await request(app).get('/issues?status=open');
      expect(byStatus.status).toBe(200);
      expect(byStatus.body).toHaveLength(2);
      expect(byStatus.body.every((i: { status: string }) => i.status === 'open')).toBe(true);

      const byPriority = await request(app).get('/issues?priority=high');
      expect(byPriority.status).toBe(200);
      expect(byPriority.body).toHaveLength(2);
      expect(byPriority.body.every((i: { priority: string }) => i.priority === 'high')).toBe(true);

      const byBoth = await request(app).get('/issues?status=in_progress&priority=high');
      expect(byBoth.status).toBe(200);
      expect(byBoth.body).toHaveLength(1);
      expect(byBoth.body[0].title).toBe('In progress high');
    });

    it('returns 400 when status or priority query parameter is invalid', async () => {
      const badStatus = await request(app).get('/issues?status=invalid_status');
      expect(badStatus.status).toBe(400);
      expect(badStatus.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: expect.any(String),
        },
      });

      const badPriority = await request(app).get('/issues?priority=urgent');
      expect(badPriority.status).toBe(400);
      expect(badPriority.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: expect.any(String),
        },
      });
    });
  });

  describe('GET /issues sorting', () => {
    async function seed(): Promise<void> {
      const items = [
        { title: 'Low one', priority: 'low', status: 'open' },
        { title: 'High one', priority: 'high', status: 'open' },
        { title: 'Medium one', priority: 'medium', status: 'closed' },
        { title: 'High two', priority: 'high', status: 'closed' },
        { title: 'Low two', priority: 'low', status: 'open' },
        { title: 'Medium two', priority: 'medium', status: 'open' },
      ];
      for (const item of items) {
        await request(app).post('/issues').send(item);
      }
    }

    const titles = (body: Array<{ title: string }>): string[] => body.map((i) => i.title);

    it('GET /issues?sort=priority returns high, medium, low then newest first', async () => {
      await seed();
      const res = await request(app).get('/issues?sort=priority');
      expect(res.status).toBe(200);
      const priorities = res.body.map((i: { priority: string }) => i.priority);
      expect(priorities).toEqual(['high', 'high', 'medium', 'medium', 'low', 'low']);
      const sorted = [...res.body];
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i - 1].priority === sorted[i].priority) {
          expect(sorted[i - 1].createdAt >= sorted[i].createdAt).toBe(true);
        }
      }
      expect(titles(res.body)).toEqual([
        'High two',
        'High one',
        'Medium two',
        'Medium one',
        'Low two',
        'Low one',
      ]);
    });

    it('GET /issues without sort remains newest first', async () => {
      await seed();
      const res = await request(app).get('/issues');
      expect(res.status).toBe(200);
      expect(titles(res.body)).toEqual([
        'Medium two',
        'Low two',
        'High two',
        'Medium one',
        'High one',
        'Low one',
      ]);
    });

    it('applies filters and sort together', async () => {
      await seed();

      const byStatus = await request(app).get('/issues?sort=priority&status=open');
      expect(byStatus.status).toBe(200);
      expect(titles(byStatus.body)).toEqual(['High one', 'Medium two', 'Low two', 'Low one']);

      const byPriority = await request(app).get('/issues?sort=priority&priority=high');
      expect(byPriority.status).toBe(200);
      expect(titles(byPriority.body)).toEqual(['High two', 'High one']);

      const both = await request(app).get('/issues?priority=low&status=open&sort=priority');
      expect(both.status).toBe(200);
      expect(titles(both.body)).toEqual(['Low two', 'Low one']);
    });

    it('returns 400 with the standard error shape for unsupported sort values', async () => {
      const urls = [
        '/issues?sort=title',
        '/issues?sort=PRIORITY',
        '/issues?sort=',
        '/issues?sort=priority&sort=priority',
        '/issues?sort[]=priority',
      ];
      for (const url of urls) {
        const res = await request(app).get(url);
        expect(res.status, url).toBe(400);
        expect(res.body, url).toEqual({
          error: {
            code: 'VALIDATION_ERROR',
            message: expect.any(String),
          },
        });
      }
    });

    it('rejects SQL-injection-style sort values and leaves the table intact', async () => {
      await request(app).post('/issues').send({ title: 'Survivor' });

      const res = await request(app).get(
        `/issues?sort=${encodeURIComponent('priority;DROP TABLE issues')}`,
      );
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');

      const after = await request(app).get('/issues');
      expect(after.status).toBe(200);
      expect(after.body).toHaveLength(1);
    });
  });

  describe('GET /issues?search=', () => {
    it('searches title and description case-insensitively and combines with status, priority, and sort', async () => {
      await request(app).post('/issues').send({
        title: 'Auth timeout',
        description: 'Token expires early',
        status: 'open',
        priority: 'high',
      });
      await request(app).post('/issues').send({
        title: 'UI glitch',
        description: 'Auth button misaligned',
        status: 'closed',
        priority: 'low',
      });
      await request(app).post('/issues').send({
        title: 'Other issue',
        description: 'Database migration',
        status: 'open',
        priority: 'high',
      });

      const searchOnly = await request(app).get('/issues?search=AUTH');
      expect(searchOnly.status).toBe(200);
      expect(searchOnly.body).toHaveLength(2);

      const combined = await request(app).get('/issues?search=auth&status=open&priority=high');
      expect(combined.status).toBe(200);
      expect(combined.body).toHaveLength(1);
      expect(combined.body[0].title).toBe('Auth timeout');
    });

    it('treats empty or whitespace-only search as absent', async () => {
      await request(app).post('/issues').send({ title: 'First issue' });
      await request(app).post('/issues').send({ title: 'Second issue' });

      const res = await request(app).get('/issues?search=%20%20%20');
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
    });

    it('escapes % wildcard in search so it does not match everything', async () => {
      await request(app).post('/issues').send({ title: '100% CPU usage' });
      await request(app).post('/issues').send({ title: 'Normal issue' });

      const res = await request(app).get(`/issues?search=${encodeURIComponent('%')}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].title).toBe('100% CPU usage');
    });

    it('returns 400 when search exceeds 200 characters', async () => {
      const longSearch = 'a'.repeat(201);
      const res = await request(app).get(`/issues?search=${longSearch}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /issues/summary', () => {
    it('returns { total, open, closed } over full dataset including in_progress in total', async () => {
      const empty = await request(app).get('/issues/summary');
      expect(empty.status).toBe(200);
      expect(empty.body).toEqual({ total: 0, open: 0, closed: 0 });

      await request(app).post('/issues').send({ title: 'Open one', status: 'open' });
      await request(app).post('/issues').send({ title: 'In progress one', status: 'in_progress' });
      await request(app).post('/issues').send({ title: 'Closed one', status: 'closed' });

      const res = await request(app).get('/issues/summary');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ total: 3, open: 1, closed: 1 });
    });
  });

  describe('GET /issues/:id', () => {
    it('returns the requested issue', async () => {
      const created = await request(app)
        .post('/issues')
        .send({ title: 'Lookup issue' });

      const res = await request(app).get(`/issues/${created.body.id}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual(created.body);
    });

    it('returns 404 when issue does not exist', async () => {
      const res = await request(app).get('/issues/non-existent-id');
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'Issue with id "non-existent-id" was not found.',
        },
      });
    });
  });

  describe('PATCH /issues/:id', () => {
    it('updates specified fields on an existing issue', async () => {
      const created = await request(app)
        .post('/issues')
        .send({ title: 'Patch target', priority: 'low' });

      const res = await request(app)
        .patch(`/issues/${created.body.id}`)
        .send({ status: 'in_progress', priority: 'high' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: created.body.id,
        title: 'Patch target',
        status: 'in_progress',
        priority: 'high',
      });
    });

    it('returns 400 when updating title outside 3-120 character bounds', async () => {
      const created = await request(app)
        .post('/issues')
        .send({ title: 'Valid title' });

      const tooShort = await request(app)
        .patch(`/issues/${created.body.id}`)
        .send({ title: ' hi ' });
      expect(tooShort.status).toBe(400);
      expect(tooShort.body.error.code).toBe('VALIDATION_ERROR');

      const validTrimmed = await request(app)
        .patch(`/issues/${created.body.id}`)
        .send({ title: '  Updated title  ' });
      expect(validTrimmed.status).toBe(200);
      expect(validTrimmed.body.title).toBe('Updated title');
    });

    it('returns 400 when no updatable fields are provided', async () => {
      const created = await request(app)
        .post('/issues')
        .send({ title: 'Empty patch' });

      const res = await request(app)
        .patch(`/issues/${created.body.id}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 when updating a non-existent issue', async () => {
      const res = await request(app)
        .patch('/issues/non-existent-id')
        .send({ status: 'closed' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('DELETE /issues/:id', () => {
    it('deletes an existing issue and returns 204', async () => {
      const created = await request(app)
        .post('/issues')
        .send({ title: 'Delete target' });

      const delRes = await request(app).delete(`/issues/${created.body.id}`);
      expect(delRes.status).toBe(204);

      const getRes = await request(app).get(`/issues/${created.body.id}`);
      expect(getRes.status).toBe(404);
    });

    it('returns 404 when deleting a non-existent issue', async () => {
      const res = await request(app).delete('/issues/non-existent-id');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });
});
