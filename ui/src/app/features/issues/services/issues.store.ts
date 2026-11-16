import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  CreateIssuePayload,
  Issue,
  IssuePriority,
  IssueQueryParams,
  IssueStatus,
  IssueSummary,
  UpdateIssuePayload,
} from '../../../core/models/issue.model';
import { IssueApiService } from '../../../core/services/issue-api.service';

export function toUserErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    const apiMessage = err.error?.error?.message;
    if (typeof apiMessage === 'string' && apiMessage.trim().length > 0 && err.status < 500) {
      return apiMessage;
    }
    if (err.status === 0) {
      return 'Unable to reach the server. Please check that the API is running and try again.';
    }
    if (err.status >= 500) {
      return 'A server error occurred. Please try again.';
    }
  }
  return fallback;
}

@Injectable({
  providedIn: 'root',
})
export class IssuesStore {
  private readonly api = inject(IssueApiService);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly issues = signal<Issue[]>([]);
  readonly summary = signal<IssueSummary>({ total: 0, open: 0, closed: 0 });
  readonly search = signal<string>('');
  readonly status = signal<IssueStatus | ''>('');
  readonly priority = signal<IssuePriority | ''>('');
  readonly selectedIssue = signal<Issue | null>(null);
  readonly highlightedIssueId = signal<string | null>(null);
  readonly showCreateForm = signal<boolean>(false);

  readonly loading = signal<boolean>(false);
  readonly detailsLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly mutationPending = signal<boolean>(false);
  readonly mutationError = signal<string | null>(null);

  readonly hasActiveFilters = computed(
    () => this.search().trim().length > 0 || this.status() !== '' || this.priority() !== '',
  );

  loadDashboard(): void {
    this.loadIssues();
    this.loadSummary();
  }

  loadIssues(): void {
    this.loading.set(true);
    this.error.set(null);

    this.api.listIssues(this.buildQueryParams()).subscribe({
      next: (items) => {
        this.issues.set(items);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(toUserErrorMessage(err, 'Failed to load issues. Please try again.'));
        this.loading.set(false);
      },
    });
  }

  loadSummary(): void {
    this.api.getSummary().subscribe({
      next: (summary) => {
        this.summary.set(summary);
      },
      error: () => {
        // Summary failure is secondary to main list error handling
      },
    });
  }

  setSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.loadIssues();
    }, 300);
  }

  setStatus(value: IssueStatus | ''): void {
    this.status.set(value);
    this.loadIssues();
  }

  setPriority(value: IssuePriority | ''): void {
    this.priority.set(value);
    this.loadIssues();
  }

  clearFilters(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.search.set('');
    this.status.set('');
    this.priority.set('');
    this.loadIssues();
  }

  openCreateForm(): void {
    this.mutationError.set(null);
    this.showCreateForm.set(true);
  }

  closeCreateForm(): void {
    this.showCreateForm.set(false);
    this.mutationError.set(null);
  }

  createIssue(payload: CreateIssuePayload): void {
    this.mutationPending.set(true);
    this.mutationError.set(null);

    this.api.createIssue(payload).subscribe({
      next: (created) => {
        this.mutationPending.set(false);
        this.showCreateForm.set(false);
        this.clearFiltersHidingIssue(created);
        this.highlightedIssueId.set(created.id);
        this.loadIssues();
        this.loadSummary();
      },
      error: (err) => {
        this.mutationPending.set(false);
        this.mutationError.set(
          toUserErrorMessage(err, 'Unable to create issue. Please try again.'),
        );
      },
    });
  }

  openIssueDetails(id: string): void {
    this.mutationError.set(null);
    this.detailsLoading.set(true);

    this.api.getIssue(id).subscribe({
      next: (issue) => {
        this.selectedIssue.set(issue);
        this.detailsLoading.set(false);
      },
      error: (err) => {
        this.detailsLoading.set(false);
        this.mutationError.set(
          toUserErrorMessage(err, 'Unable to load issue details. Please try again.'),
        );
      },
    });
  }

  closeIssueDetails(): void {
    this.selectedIssue.set(null);
    this.detailsLoading.set(false);
    this.mutationError.set(null);
  }

  updateIssue(id: string, payload: UpdateIssuePayload): void {
    this.mutationPending.set(true);
    this.mutationError.set(null);

    this.api.updateIssue(id, payload).subscribe({
      next: (updated) => {
        this.mutationPending.set(false);
        this.selectedIssue.set(updated);
        this.issues.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.loadIssues();
        this.loadSummary();
      },
      error: (err) => {
        this.mutationPending.set(false);
        this.mutationError.set(
          toUserErrorMessage(err, 'Unable to save changes. Please try again.'),
        );
      },
    });
  }

  private clearFiltersHidingIssue(issue: Issue): void {
    const activeStatus = this.status();
    if (activeStatus !== '' && activeStatus !== issue.status) {
      this.status.set('');
    }
    const activePriority = this.priority();
    if (activePriority !== '' && activePriority !== issue.priority) {
      this.priority.set('');
    }
    const activeSearch = this.search().trim().toLowerCase();
    if (
      activeSearch.length > 0 &&
      !issue.title.toLowerCase().includes(activeSearch) &&
      !issue.description.toLowerCase().includes(activeSearch)
    ) {
      this.search.set('');
    }
  }

  private buildQueryParams(): IssueQueryParams {
    const params: IssueQueryParams = {};
    const searchVal = this.search().trim();
    if (searchVal.length > 0) {
      params.search = searchVal;
    }
    const statusVal = this.status();
    if (statusVal !== '') {
      params.status = statusVal;
    }
    const priorityVal = this.priority();
    if (priorityVal !== '') {
      params.priority = priorityVal;
    }
    return params;
  }
}
