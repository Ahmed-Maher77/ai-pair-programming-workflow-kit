import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Issue } from '../models/issue.model';
import { IssueApiService } from './issue-api.service';

describe('IssueApiService', () => {
  let service: IssueApiService;
  let httpMock: HttpTestingController;

  const sampleIssue: Issue = {
    id: '1',
    title: 'Sample issue',
    description: 'Description',
    status: 'open',
    priority: 'high',
    createdAt: '2026-11-16T10:00:00.000Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(IssueApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists issues with combined query params', () => {
    let result: Issue[] | undefined;
    service
      .listIssues({ search: 'login', status: 'open', priority: 'high' })
      .subscribe((issues) => (result = issues));

    const req = httpMock.expectOne('/api/issues?search=login&status=open&priority=high');
    expect(req.request.method).toBe('GET');
    req.flush([sampleIssue]);

    expect(result).toEqual([sampleIssue]);
  });

  it('fetches full-dataset summary', () => {
    service.getSummary().subscribe((summary) => {
      expect(summary).toEqual({ total: 3, open: 1, closed: 1 });
    });

    const req = httpMock.expectOne('/api/issues/summary');
    expect(req.request.method).toBe('GET');
    req.flush({ total: 3, open: 1, closed: 1 });
  });

  it('fetches a single issue, creates an issue, and updates an issue', () => {
    service.getIssue('1').subscribe((issue) => expect(issue.id).toBe('1'));
    const getReq = httpMock.expectOne('/api/issues/1');
    expect(getReq.request.method).toBe('GET');
    getReq.flush(sampleIssue);

    service
      .createIssue({ title: 'New', description: '', priority: 'medium' })
      .subscribe((issue) => expect(issue.title).toBe('New'));
    const postReq = httpMock.expectOne('/api/issues');
    expect(postReq.request.method).toBe('POST');
    postReq.flush({ ...sampleIssue, id: '2', title: 'New', priority: 'medium' });

    service
      .updateIssue('1', { status: 'closed', priority: 'low' })
      .subscribe((issue) => expect(issue.status).toBe('closed'));
    const patchReq = httpMock.expectOne('/api/issues/1');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ status: 'closed', priority: 'low' });
    patchReq.flush({ ...sampleIssue, status: 'closed', priority: 'low' });
  });
});
