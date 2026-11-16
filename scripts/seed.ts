import crypto from 'node:crypto';
import { openDatabase } from '../src/db.js';
import { IssueRepository } from '../src/issues/repository.js';
import type { Issue } from '../src/issues/types.js';

const SAMPLE_ISSUES: Array<Omit<Issue, 'id' | 'createdAt'>> = [
  {
    title: 'Set up CI typecheck and test workflow',
    description: 'Ensure every pull request runs tsc --noEmit and vitest run.',
    status: 'closed',
    priority: 'high',
  },
  {
    title: 'Add request logging middleware',
    description: 'Log HTTP method, path, status code, and response time.',
    status: 'open',
    priority: 'low',
  },
  {
    title: 'Validate issue title length bounds',
    description: 'Reject titles shorter than 3 characters or longer than 120 characters.',
    status: 'in_progress',
    priority: 'medium',
  },
  {
    title: 'Return 400 on malformed JSON body',
    description: 'Return structured JSON error instead of Express HTML error page.',
    status: 'closed',
    priority: 'medium',
  },
  {
    title: 'Document local SQLite inspection steps',
    description: 'Add instructions for inspecting data/issues.db in README.',
    status: 'open',
    priority: 'low',
  },
  {
    title: 'Add pagination metadata to GET /issues',
    description: 'Evaluate limit/offset support for larger issue lists.',
    status: 'open',
    priority: 'medium',
  },
  {
    title: 'Fix race condition in concurrent PATCH requests',
    description: 'Verify SQLite transaction isolation for partial updates.',
    status: 'in_progress',
    priority: 'high',
  },
  {
    title: 'Add health check endpoint',
    description: 'Expose GET /health returning service and DB status.',
    status: 'open',
    priority: 'high',
  },
];

function seed(): void {
  const db = openDatabase();
  try {
    const repository = new IssueRepository(db);
    const existing = repository.findAll();

    if (existing.length > 0) {
      console.log(`Database already contains ${existing.length} issues. Skipping seed.`);
      return;
    }

    const baseTime = Date.now() - SAMPLE_ISSUES.length * 60_000;
    SAMPLE_ISSUES.forEach((item, index) => {
      repository.create({
        id: crypto.randomUUID(),
        title: item.title,
        description: item.description,
        status: item.status,
        priority: item.priority,
        createdAt: new Date(baseTime + index * 60_000).toISOString(),
      });
    });

    console.log(`Seeded ${SAMPLE_ISSUES.length} sample issues.`);
  } finally {
    db.close();
  }
}

seed();
