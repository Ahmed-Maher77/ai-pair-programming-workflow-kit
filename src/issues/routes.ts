import { Router } from 'express';
import type { IssueService } from './service.js';

/**
 * Express router for /issues endpoints.
 */
export function createIssuesRouter(service: IssueService): Router {
  const router = Router();

  router.post('/', (req, res, next) => {
    try {
      const issue = service.createIssue(req.body);
      res.status(201).json(issue);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', (req, res, next) => {
    try {
      const issues = service.listIssues(req.query);
      res.status(200).json(issues);
    } catch (err) {
      next(err);
    }
  });

  router.get('/summary', (_req, res, next) => {
    try {
      const summary = service.getSummary();
      res.status(200).json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const issue = service.getIssueById(req.params.id);
      res.status(200).json(issue);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const issue = service.updateIssue(req.params.id, req.body);
      res.status(200).json(issue);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      service.deleteIssue(req.params.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
