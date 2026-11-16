import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Issue } from '../../../core/models/issue.model';
import { IssuesStore } from './issues.store';

describe('IssuesStore', () => {
  let store: IssuesStore;
  let httpMock: HttpTestingController;

  const sampleIssue: Issue = {
    id: 'issue-1',
    title: 'Login error',
    description: 'Fails on empty password',
    status: 'open',
    priority: 'high',
    createdAt: '2026-11-16T10:00:00.000Z',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), IssuesStore],
    });
    store = TestBed.inject(IssuesStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.useRealTimers();
  });

  it('combines search, status, and priority filters in the API request', () => {
    store.setSearch('login');
    vi.advanceTimersByTime(300);
    httpMock.expectOne('/api/issues?search=login').flush([sampleIssue]);

    store.setStatus('open');
    httpMock.expectOne('/api/issues?search=login&status=open').flush([sampleIssue]);

    store.setPriority('high');
    const req = httpMock.expectOne('/api/issues?search=login&status=open&priority=high');
    expect(req.request.method).toBe('GET');
    req.flush([sampleIssue]);

    expect(store.issues()).toEqual([sampleIssue]);
  });

  it('clears all filters and reloads the full list', () => {
    store.setStatus('closed');
    httpMock.expectOne('/api/issues?status=closed').flush([]);

    store.clearFilters();
    expect(store.search()).toBe('');
    expect(store.status()).toBe('');
    expect(store.priority()).toBe('');

    const req = httpMock.expectOne('/api/issues');
    req.flush([sampleIssue]);
    expect(store.issues()).toEqual([sampleIssue]);
  });

  it('clears conflicting filters after creating an issue so the new issue is visible', () => {
    store.setStatus('closed');
    httpMock.expectOne('/api/issues?status=closed').flush([]);

    store.createIssue({
      title: 'New open issue',
      description: 'Details',
      priority: 'medium',
    });

    const createReq = httpMock.expectOne('/api/issues');
    expect(createReq.request.method).toBe('POST');
    createReq.flush({
      id: 'issue-2',
      title: 'New open issue',
      description: 'Details',
      status: 'open',
      priority: 'medium',
      createdAt: '2026-11-16T11:00:00.000Z',
    });

    expect(store.status()).toBe('');
    expect(store.highlightedIssueId()).toBe('issue-2');

    httpMock.expectOne('/api/issues').flush([sampleIssue]);
    httpMock.expectOne('/api/issues/summary').flush({ total: 2, open: 2, closed: 0 });
  });
});
