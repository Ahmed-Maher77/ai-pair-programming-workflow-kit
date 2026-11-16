import { Component, input, output } from '@angular/core';
import { IssuePriority } from '../../../../core/models/issue.model';

@Component({
  selector: 'app-issue-filters',
  standalone: true,
  template: `
    <section class="toolbar-row" aria-label="Filter issues">
      <div class="toolbar-left">
        <div class="priority-filter">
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

        <button
          type="button"
          class="btn-clear"
          [disabled]="!hasActiveFilters()"
          (click)="clearFilters.emit()"
        >
          Clear filters
        </button>
      </div>

      <div class="toolbar-right">
        <span class="visible-count">{{ countLabel() }}</span>
      </div>
    </section>
  `,
  styles: `
    .toolbar-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 16px;
      background: var(--surface-toolbar);
      border-radius: var(--radius-toolbar);
    }

    .toolbar-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
    }

    .priority-filter {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    label {
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
    }

    select {
      height: 30px;
      padding: 0 8px;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }

    .btn-clear {
      height: 30px;
      padding: 0 8px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }

    .btn-clear:hover:not(:disabled) {
      color: var(--brand);
      background: var(--surface);
    }

    .btn-clear:disabled {
      color: var(--muted);
      opacity: 0.5;
      cursor: not-allowed;
    }

    .toolbar-right {
      display: flex;
      align-items: center;
    }

    .visible-count {
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
    }
  `,
})
export class IssueFiltersComponent {
  readonly priority = input<IssuePriority | ''>('');
  readonly hasActiveFilters = input<boolean>(false);
  readonly visibleCount = input<number>(0);

  readonly priorityChange = output<IssuePriority | ''>();
  readonly clearFilters = output<void>();

  countLabel(): string {
    const count = this.visibleCount();
    if (count === 0) {
      return '0 of 0';
    }
    return `1\u2013${count} of ${count}`;
  }

  onPriorityChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.priorityChange.emit(target.value as IssuePriority | '');
  }
}
