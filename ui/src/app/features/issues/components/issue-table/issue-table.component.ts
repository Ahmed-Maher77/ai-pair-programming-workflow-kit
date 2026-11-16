import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import {
  Issue,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../../../../core/models/issue.model';

export interface IssueSelectEvent {
  id: string;
  triggerEl: HTMLElement;
}

@Component({
  selector: 'app-issue-table',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="table-container">
      <table class="issues-table">
        <thead>
          <tr>
            <th scope="col">Issue</th>
            <th scope="col">Status</th>
            <th scope="col">Priority</th>
            <th scope="col">Created</th>
            <th scope="col" class="col-action">Action</th>
          </tr>
        </thead>
        <tbody>
          @for (issue of issues(); track issue.id) {
            <tr [class.row-highlighted]="issue.id === highlightedId()">
              <td class="col-issue">
                <div class="issue-title">{{ issue.title }}</div>
                @if (issue.description) {
                  <div class="issue-preview">{{ issue.description }}</div>
                }
              </td>
              <td>
                <span class="badge status-{{ issue.status }}">
                  {{ statusLabels[issue.status] }}
                </span>
              </td>
              <td>
                <span class="badge priority-{{ issue.priority }}">
                  {{ priorityLabels[issue.priority] }}
                </span>
              </td>
              <td class="col-date">{{ issue.createdAt | date: 'mediumDate' }}</td>
              <td class="col-action">
                <button
                  type="button"
                  class="btn-view"
                  [attr.aria-label]="'View issue: ' + issue.title"
                  (click)="onSelect(issue.id, $event)"
                >
                  View
                </button>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    .table-container {
      width: 100%;
      overflow-x: auto;
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
    }

    .issues-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 640px;
      text-align: left;
    }

    th,
    td {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border-color);
      vertical-align: middle;
    }

    tbody tr:last-child td {
      border-bottom: none;
    }

    th {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--text-secondary);
      background: var(--bg-subtle);
    }

    tbody tr:hover {
      background: #f9fafb;
    }

    tbody tr.row-highlighted {
      background: #eff6ff;
    }

    .col-issue {
      max-width: 380px;
    }

    .issue-title {
      font-weight: 600;
      color: var(--text-primary);
    }

    .issue-preview {
      margin-top: 2px;
      font-size: 13px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .col-date {
      white-space: nowrap;
      color: var(--text-secondary);
      font-size: 13px;
    }

    .col-action {
      width: 96px;
      text-align: right;
    }

    .badge {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      font-weight: 600;
      border-radius: var(--radius-sm);
      border: 1px solid transparent;
      white-space: nowrap;
    }

    .status-open {
      color: var(--status-open-text);
      background: var(--status-open-bg);
      border-color: var(--status-open-border);
    }

    .status-in_progress {
      color: var(--status-in-progress-text);
      background: var(--status-in-progress-bg);
      border-color: var(--status-in-progress-border);
    }

    .status-closed {
      color: var(--status-closed-text);
      background: var(--status-closed-bg);
      border-color: var(--status-closed-border);
    }

    .priority-low {
      color: var(--priority-low-text);
      background: var(--priority-low-bg);
      border-color: var(--priority-low-border);
    }

    .priority-medium {
      color: var(--priority-medium-text);
      background: var(--priority-medium-bg);
      border-color: var(--priority-medium-border);
    }

    .priority-high {
      color: var(--priority-high-text);
      background: var(--priority-high-bg);
      border-color: var(--priority-high-border);
    }

    .btn-view {
      padding: 6px 12px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
      font-weight: 500;
      cursor: pointer;
    }

    .btn-view:hover {
      background: var(--bg-subtle);
    }
  `,
})
export class IssueTableComponent {
  readonly issues = input.required<Issue[]>();
  readonly highlightedId = input<string | null>(null);
  readonly selectIssue = output<IssueSelectEvent>();

  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;

  onSelect(id: string, event: MouseEvent): void {
    this.selectIssue.emit({
      id,
      triggerEl: event.currentTarget as HTMLElement,
    });
  }
}
