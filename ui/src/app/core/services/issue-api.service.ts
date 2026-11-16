import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateIssuePayload,
  Issue,
  IssueQueryParams,
  IssueSummary,
  UpdateIssuePayload,
} from '../models/issue.model';

@Injectable({
  providedIn: 'root',
})
export class IssueApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/issues';

  listIssues(filters: IssueQueryParams = {}): Observable<Issue[]> {
    let params = new HttpParams();
    if (filters.search && filters.search.trim().length > 0) {
      params = params.set('search', filters.search.trim());
    }
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.priority) {
      params = params.set('priority', filters.priority);
    }
    if (filters.sort) {
      params = params.set('sort', filters.sort);
    }
    return this.http.get<Issue[]>(this.baseUrl, { params });
  }

  getSummary(): Observable<IssueSummary> {
    return this.http.get<IssueSummary>(`${this.baseUrl}/summary`);
  }

  getIssue(id: string): Observable<Issue> {
    return this.http.get<Issue>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  createIssue(payload: CreateIssuePayload): Observable<Issue> {
    return this.http.post<Issue>(this.baseUrl, payload);
  }

  updateIssue(id: string, payload: UpdateIssuePayload): Observable<Issue> {
    return this.http.patch<Issue>(`${this.baseUrl}/${encodeURIComponent(id)}`, payload);
  }
}
