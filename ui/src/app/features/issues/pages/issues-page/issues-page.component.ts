import { Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { CreateIssuePayload, UpdateIssuePayload } from '../../../../core/models/issue.model';
import { IssueDetailsComponent } from '../../components/issue-details/issue-details.component';
import { IssueFiltersComponent } from '../../components/issue-filters/issue-filters.component';
import { IssueFormComponent } from '../../components/issue-form/issue-form.component';
import {
  IssueSelectEvent,
  IssueTableComponent,
} from '../../components/issue-table/issue-table.component';
import { IssuesStore } from '../../services/issues.store';

@Component({
  selector: 'app-issues-page',
  standalone: true,
  imports: [
    IssueFiltersComponent,
    IssueTableComponent,
    IssueFormComponent,
    IssueDetailsComponent,
  ],
  template: `
    <main class="page-shell">
      <header class="page-header">
        <div class="header-titles">
          <h1 #pageHeading tabindex="-1">Issue Tracker</h1>
          <p class="subtitle">Project workspace</p>
        </div>
        <button
          type="button"
          class="btn-primary"
          (click)="onOpenCreateForm()"
        >
          New issue
        </button>
      </header>

      <section class="summary-section" aria-labelledby="summary-label">
        <span id="summary-label" class="summary-caption">
          All issues (full dataset)
        </span>
        <div class="summary-row">
          <div class="summary-item">
            <span class="summary-metric-label">Total issues</span>
            <span class="summary-metric-value">{{ store.summary().total }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-metric-label">Open</span>
            <span class="summary-metric-value">{{ store.summary().open }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-metric-label">Closed</span>
            <span class="summary-metric-value">{{ store.summary().closed }}</span>
          </div>
        </div>
      </section>

      <app-issue-filters
        [search]="store.search()"
        [status]="store.status()"
        [priority]="store.priority()"
        [hasActiveFilters]="store.hasActiveFilters()"
        (searchChange)="store.setSearch($event)"
        (statusChange)="store.setStatus($event)"
        (priorityChange)="store.setPriority($event)"
        (clearFilters)="store.clearFilters()"
      />

      @if (store.error(); as err) {
        <div class="error-banner" role="alert">
          <span>{{ err }}</span>
          <button type="button" class="btn-retry" (click)="store.loadDashboard()">
            Retry
          </button>
        </div>
      } @else if (store.loading()) {
        <div class="state-card" role="status">
          Loading issues...
        </div>
      } @else if (store.issues().length === 0) {
        <div class="state-card">
          @if (!store.hasActiveFilters() && store.summary().total === 0) {
            <p class="empty-title">No issues exist yet.</p>
            <p class="empty-body">
              Get started by creating your first issue with the New issue button.
            </p>
          } @else if (isSearchOnly()) {
            <p class="empty-title">No issues match "{{ store.search().trim() }}".</p>
            <p class="empty-body">
              Try a different search term or clear filters.
            </p>
          } @else {
            <p class="empty-title">No results match the current filters.</p>
            <p class="empty-body">
              Try changing or clearing your active filters.
            </p>
          }
        </div>
      } @else {
        <app-issue-table
          [issues]="store.issues()"
          [highlightedId]="store.highlightedIssueId()"
          (selectIssue)="onSelectIssue($event)"
        />
      }

      @if (store.showCreateForm()) {
        <app-issue-form
          [pending]="store.mutationPending()"
          [apiError]="store.mutationError()"
          (submitIssue)="onCreateIssue($event)"
          (cancelForm)="store.closeCreateForm()"
        />
      }

      @if (store.selectedIssue() !== null || store.detailsLoading()) {
        <app-issue-details
          [issue]="store.selectedIssue()"
          [loading]="store.detailsLoading()"
          [pending]="store.mutationPending()"
          [apiError]="store.mutationError()"
          (saveChanges)="onUpdateIssue($event)"
          (closePanel)="onCloseDetails()"
        />
      }
    </main>
  `,
  styles: `
    .page-shell {
      max-width: 1040px;
      margin: 0 auto;
      padding: 24px 16px 40px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .subtitle {
      margin: 2px 0 0;
      font-size: 13px;
      color: var(--text-secondary);
    }

    .btn-primary {
      height: 36px;
      padding: 0 14px;
      border: 1px solid var(--accent-primary);
      border-radius: var(--radius-sm);
      background: var(--accent-primary);
      color: #ffffff;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-primary:hover {
      background: var(--accent-primary-hover);
    }

    .summary-section {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .summary-caption {
      font-size: 12px;
      color: var(--text-secondary);
      font-weight: 500;
    }

    .summary-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .summary-item {
      flex: 1 1 140px;
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: 12px 16px;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }

    .summary-metric-label {
      font-size: 13px;
      color: var(--text-secondary);
      font-weight: 500;
    }

    .summary-metric-value {
      font-size: 20px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .state-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: 32px 16px;
      text-align: center;
      color: var(--text-secondary);
    }

    .empty-title {
      margin: 0 0 4px;
      font-weight: 600;
      color: var(--text-primary);
    }

    .empty-body {
      margin: 0;
      font-size: 13px;
    }

    .error-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      background: var(--error-bg);
      border: 1px solid var(--error-border);
      border-radius: var(--radius-md);
      color: var(--error-text);
    }

    .btn-retry {
      height: 32px;
      padding: 0 12px;
      border: 1px solid var(--error-border);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--error-text);
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class IssuesPageComponent implements OnInit {
  readonly store = inject(IssuesStore);
  private lastDetailsTrigger: HTMLElement | null = null;
  @ViewChild('pageHeading') private pageHeading?: ElementRef<HTMLHeadingElement>;

  ngOnInit(): void {
    this.store.loadDashboard();
  }

  isSearchOnly(): boolean {
    return (
      this.store.search().trim().length > 0 &&
      this.store.status() === '' &&
      this.store.priority() === ''
    );
  }

  onOpenCreateForm(): void {
    this.store.openCreateForm();
  }

  onCreateIssue(payload: CreateIssuePayload): void {
    this.store.createIssue(payload);
  }

  onSelectIssue(event: IssueSelectEvent): void {
    this.lastDetailsTrigger = event.triggerEl;
    this.store.openIssueDetails(event.id);
  }

  onUpdateIssue(event: { id: string; payload: UpdateIssuePayload }): void {
    this.store.updateIssue(event.id, event.payload);
  }

  onCloseDetails(): void {
    this.store.closeIssueDetails();
    const trigger = this.lastDetailsTrigger;
    this.lastDetailsTrigger = null;
    // The trigger row can disappear when a save moves the issue out of the
    // active filters; fall back to the page heading so focus is never lost.
    const target = trigger?.isConnected ? trigger : this.pageHeading?.nativeElement;
    if (target) {
      queueMicrotask(() => target.focus());
    }
  }
}
