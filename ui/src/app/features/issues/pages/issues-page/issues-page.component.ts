import { Component, ElementRef, OnInit, ViewChild, computed, inject } from '@angular/core';
import {
  CreateIssuePayload,
  IssueStatus,
  UpdateIssuePayload,
} from '../../../../core/models/issue.model';
import { IssueDetailsComponent } from '../../components/issue-details/issue-details.component';
import { IssueFiltersComponent } from '../../components/issue-filters/issue-filters.component';
import { IssueFormComponent } from '../../components/issue-form/issue-form.component';
import {
  IssueSelectEvent,
  IssueTableComponent,
} from '../../components/issue-table/issue-table.component';
import { IssuesStore } from '../../services/issues.store';

interface StatusTab {
  label: string;
  value: IssueStatus | '';
  count: number;
}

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
        <h1 #pageHeading tabindex="-1">Issues</h1>

        <div class="header-search">
          <svg
            class="search-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            id="issue-search"
            type="search"
            aria-label="Search issues"
            placeholder="Search issues..."
            [value]="store.search()"
            (input)="onSearchInput($event)"
          />
        </div>

        <div class="header-actions">
          <button
            type="button"
            class="btn-icon"
            aria-label="Refresh"
            title="Refresh issues"
            (click)="store.loadDashboard()"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>

          <button
            type="button"
            class="btn-primary"
            (click)="onOpenCreateForm()"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>New issue</span>
          </button>
        </div>
      </header>

      <div class="tabs-bar">
        <span id="tabs-summary-note" class="sr-only">
          Counts cover all issues
        </span>
        <div
          class="tabs-list"
          role="tablist"
          aria-label="Filter issues by status"
          aria-describedby="tabs-summary-note"
          title="Counts cover all issues"
        >
          @for (tab of statusTabs(); track tab.value) {
            <button
              type="button"
              role="tab"
              class="tab-btn"
              [class.tab-active]="store.status() === tab.value"
              [attr.aria-selected]="store.status() === tab.value"
              (click)="store.setStatus(tab.value)"
            >
              <span class="tab-label">{{ tab.label }}</span>
              <span class="tab-chip">{{ tab.count }}</span>
            </button>
          }
        </div>
      </div>

      <app-issue-filters
        [priority]="store.priority()"
        [hasActiveFilters]="store.hasActiveFilters()"
        [visibleCount]="store.issues().length"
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
        <div class="state-empty" role="status">
          Loading issues...
        </div>
      } @else if (store.issues().length === 0) {
        <div class="state-empty">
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
          [selectedId]="store.selectedIssue()?.id ?? null"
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
      max-width: 1200px;
      margin: 0 auto;
      padding: 24px 32px 48px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      min-width: 0;
    }

    .page-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    h1 {
      margin: 0;
      font-size: 36px;
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: var(--text);
    }

    .header-search {
      position: relative;
      flex: 1 1 280px;
      max-width: 380px;
      margin: 0 auto;
    }

    .search-icon {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--muted);
      pointer-events: none;
    }

    .header-search input {
      width: 100%;
      height: 38px;
      padding: 0 12px 0 36px;
      border: 1px solid transparent;
      border-radius: var(--radius-md);
      background: var(--surface-muted);
      color: var(--text);
      font-size: 14px;
    }

    .header-search input::placeholder {
      color: var(--muted);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .btn-icon {
      width: 38px;
      height: 38px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .btn-icon:hover {
      background: var(--surface-muted);
      color: var(--text);
    }

    .btn-primary {
      height: 38px;
      padding: 0 16px;
      border: 1px solid var(--brand);
      border-radius: var(--radius-md);
      background: var(--brand);
      color: var(--on-brand);
      font-size: 14px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      white-space: nowrap;
    }

    .btn-primary:hover {
      background: var(--brand-hover);
      border-color: var(--brand-hover);
    }

    .tabs-bar {
      border-bottom: 1px solid var(--line);
      overflow-x: auto;
      scrollbar-width: none;
    }

    .tabs-bar::-webkit-scrollbar {
      display: none;
    }

    .tabs-list {
      display: flex;
      align-items: center;
      gap: 28px;
      min-width: max-content;
    }

    .tab-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 2px 12px;
      border: none;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
      background: transparent;
      color: var(--muted);
      font-size: 18px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }

    .tab-btn:hover {
      color: var(--text);
    }

    .tab-btn.tab-active {
      color: var(--brand);
      border-bottom-color: var(--brand);
    }

    .tab-chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 22px;
      padding: 0 7px;
      border-radius: var(--radius-sm);
      background: var(--surface-pill);
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      line-height: 1;
    }

    .tab-btn.tab-active .tab-chip {
      background: var(--brand);
      color: var(--on-brand);
    }

    .state-empty {
      padding: 48px 16px;
      text-align: center;
      color: var(--muted);
    }

    .empty-title {
      margin: 0 0 4px;
      font-size: 15px;
      font-weight: 600;
      color: var(--text-secondary);
    }

    .empty-body {
      margin: 0;
      font-size: 13px;
      color: var(--muted);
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
      color: var(--error-fg);
    }

    .btn-retry {
      height: 32px;
      padding: 0 12px;
      border: 1px solid var(--error-border);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--error-fg);
      font-weight: 600;
      cursor: pointer;
    }

    @media (max-width: 899px) {
      .page-shell {
        padding: 20px 20px 40px;
      }

      .header-search {
        order: 3;
        flex: 1 0 100%;
        max-width: none;
        margin: 0;
      }
    }

    @media (max-width: 639px) {
      .page-shell {
        padding: 16px 16px 32px;
      }

      h1 {
        font-size: 28px;
      }

      .tab-btn {
        font-size: 16px;
      }
    }
  `,
})
export class IssuesPageComponent implements OnInit {
  readonly store = inject(IssuesStore);
  private lastDetailsTrigger: HTMLElement | null = null;
  @ViewChild('pageHeading') private pageHeading?: ElementRef<HTMLHeadingElement>;

  readonly statusTabs = computed<StatusTab[]>(() => {
    const s = this.store.summary();
    const inProgress = Math.max(0, s.total - s.open - s.closed);
    return [
      { label: 'All', value: '', count: s.total },
      { label: 'Open', value: 'open', count: s.open },
      { label: 'In progress', value: 'in_progress', count: inProgress },
      { label: 'Closed', value: 'closed', count: s.closed },
    ];
  });

  ngOnInit(): void {
    this.store.loadDashboard();
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.store.setSearch(target.value);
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
