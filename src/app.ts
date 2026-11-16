import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { AppError, NotFoundError } from './errors.js';
import { IssueRepository } from './issues/repository.js';
import { createIssuesRouter } from './issues/routes.js';
import { IssueService } from './issues/service.js';

/**
 * Express application factory. Accepts an open SQLite database and does not bind a port.
 */
export function createApp(db: DatabaseSync): Express {
  const app = express();
  app.use(express.json());

  const repository = new IssueRepository(db);
  const service = new IssueService(repository);

  app.use('/issues', createIssuesRouter(service));

  app.use((_req, _res, next) => {
    next(new NotFoundError('Route not found.'));
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        },
      });
      return;
    }

    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
        },
      });
      return;
    }

    console.error(err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error.',
      },
    });
  });

  return app;
}
