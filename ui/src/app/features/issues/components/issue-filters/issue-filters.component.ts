import { Component, input, output } from '@angular/core';
import { IssuePriority, IssueStatus } from '../../../../core/models/issue.model';

@Component({
  selector: 'app-issue-filters',
  standalone: true,
  template: `
    <section class="filters-bar" aria-label="Filter issues">
      <div class="filter-field filter-search">
        <label for="issue-search">Search</label>
        <input
          id="issue-search"
          type="search"
          placeholder="Search title or description..."
          [value]="search()"
          (input)="onSearchInput($event)"
        />
      </div>

      <div class="filter-field">
        <label for="issue-status-filter">Status</label>
        <select
          id="issue-status-filter"
          [value]="status()"
          (change)="onStatusChange($event)"
        >
          <option value="">All</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      <div class="filter-field">
        <label for="issue-priority-filter">Priority</label>
        <select
          id="issue-priority-filter"
          [value]="priority()"
          (change)="onPriorityChange($event)"
        >
          <option value="">All</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </div>

      <div class="filter-actions">
        <button
          type="button"
          class="btn-secondary"
          [disabled]="!hasActiveFilters()"
          (click)="clearFilters.emit()"
        >
          Clear filters
        </button>
      </div>
    </section>
  `,
  styles: `
    .filters-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-end;
      padding: 14px 16px;
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
    }

    .filter-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 140px;
    }

    .filter-search {
      flex: 1 1 240px;
    }

    label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
    }

    input,
    select {
      height: 36px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
    }

    .filter-actions {
      display: flex;
      align-items: flex-end;
    }

    .btn-secondary {
      height: 36px;
      padding: 0 12px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
      font-weight: 500;
      cursor: pointer;
    }

    .btn-secondary:hover:not(:disabled) {
      background: var(--bg-subtle);
    }

    .btn-secondary:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `,
})
export class IssueFiltersComponent {
  readonly search = input<string>('');
  readonly status = input<IssueStatus | ''>('');
  readonly priority = input<IssuePriority | ''>('');
  readonly hasActiveFilters = input<boolean>(false);

  readonly searchChange = output<string>();
  readonly statusChange = output<IssueStatus | ''>();
  readonly priorityChange = output<IssuePriority | ''>();
  readonly clearFilters = output<void>();

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchChange.emit(target.value);
  }

  onStatusChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.statusChange.emit(target.value as IssueStatus | '');
  }

  onPriorityChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.priorityChange.emit(target.value as IssuePriority | '');
  }
}
