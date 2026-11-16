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
            <th scope="col" class="col-id">
              <span class="th-content">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <rect x="3" y="2" width="10" height="12" rx="1.5" />
                  <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" stroke-linecap="round" />
                </svg>
                Issue
              </span>
            </th>
            <th scope="col" class="col-subject">
              <span class="th-content">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <circle cx="8" cy="8" r="4.5" />
                </svg>
                Subject
              </span>
            </th>
            <th scope="col" class="col-date">
              <span class="th-content">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <circle cx="8" cy="8" r="5.5" />
                  <path d="M8 5v3.2l2 1.3" stroke-linecap="round" />
                </svg>
                Created
              </span>
            </th>
            <th scope="col" class="col-priority">
              <span class="th-content">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <path d="M3 13V3m0 1h8l-1.8 2.5L11 9H3" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                Priority
              </span>
            </th>
            <th scope="col" class="col-status">
              <span class="th-content">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                Status
              </span>
            </th>
            <th scope="col" class="col-action">Action</th>
          </tr>
        </thead>
        <tbody>
          @for (issue of issues(); track issue.id) {
            <tr
              [class.row-highlighted]="issue.id === highlightedId()"
              [class.row-selected]="issue.id === selectedId()"
            >
              <td class="col-id">
                <span class="id-cell">
                  <svg class="doc-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
                    <rect x="3" y="2" width="10" height="12" rx="1.5" />
                    <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" stroke-linecap="round" />
                  </svg>
                  <span class="short-id">{{ shortId(issue.id) }}</span>
                </span>
              </td>
              <td class="col-subject">
                <div class="subject-row">
                  <span class="subject-dot" aria-hidden="true"></span>
                  <div class="subject-text">
                    <div class="issue-title">{{ issue.title }}</div>
                    @if (issue.description) {
                      <div class="issue-preview">{{ issue.description }}</div>
                    }
                  </div>
                </div>
              </td>
              <td class="col-date">{{ issue.createdAt | date: 'dd.MM.yy HH:mm' }}</td>
              <td class="col-priority">
                <span class="priority-text priority-{{ issue.priority }}">
                  {{ priorityLabels[issue.priority] }}
                </span>
              </td>
              <td class="col-status">
                <span class="status-pill status-{{ issue.status }}">
                  {{ statusLabels[issue.status] }}
                </span>
              </td>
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
      background: var(--surface);
      padding: 2px;
    }

    .issues-table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      min-width: 640px;
      text-align: left;
    }

    th {
      padding: 10px 12px;
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
      border-bottom: 1px solid var(--line-subtle);
      background: var(--surface);
      white-space: nowrap;
    }

    .th-content {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    td {
      padding: 10px 12px;
      min-height: 44px;
      border-bottom: 1px solid var(--line-subtle);
      vertical-align: middle;
      background: var(--surface);
    }

    tbody tr:last-child td {
      border-bottom: none;
    }

    tbody tr {
      transition: box-shadow 0.12s ease;
    }

    tbody tr:hover,
    tbody tr.row-selected,
    tbody tr.row-highlighted {
      position: relative;
      z-index: 1;
      box-shadow: var(--row-shadow);
      border-radius: var(--radius-md);
    }

    tbody tr:hover td,
    tbody tr.row-selected td,
    tbody tr.row-highlighted td {
      background: var(--surface);
      border-bottom-color: transparent;
    }

    tbody tr:hover td:first-child,
    tbody tr.row-selected td:first-child,
    tbody tr.row-highlighted td:first-child {
      border-top-left-radius: var(--radius-md);
      border-bottom-left-radius: var(--radius-md);
    }

    tbody tr:hover td:last-child,
    tbody tr.row-selected td:last-child,
    tbody tr.row-highlighted td:last-child {
      border-top-right-radius: var(--radius-md);
      border-bottom-right-radius: var(--radius-md);
    }

    .col-id {
      width: 104px;
      white-space: nowrap;
    }

    .id-cell {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--muted);
      font-size: 13px;
    }

    .doc-icon {
      flex-shrink: 0;
      color: var(--muted);
    }

    .short-id {
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.02em;
    }

    .col-subject {
      max-width: 380px;
    }

    .subject-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .subject-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--dot-green);
      flex-shrink: 0;
    }

    .subject-text {
      min-width: 0;
      flex: 1 1 auto;
    }

    .issue-title {
      font-weight: 600;
      color: var(--text);
      font-size: 14px;
      line-height: 1.35;
    }

    .issue-preview {
      margin-top: 1px;
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .col-date {
      white-space: nowrap;
      color: var(--muted);
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }

    .col-priority {
      white-space: nowrap;
    }

    .priority-text {
      font-size: 13px;
      font-weight: 500;
    }

    .priority-low {
      color: var(--prio-low);
    }

    .priority-medium {
      color: var(--prio-medium);
    }

    .priority-high {
      color: var(--prio-high);
    }

    .col-status {
      white-space: nowrap;
    }

    .status-pill {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      font-weight: 500;
      border-radius: var(--radius-sm);
      white-space: nowrap;
    }

    .status-open {
      color: var(--status-open-fg);
      background: var(--status-open-bg);
    }

    .status-in_progress {
      color: var(--status-in-progress-fg);
      background: var(--status-in-progress-bg);
    }

    .status-closed {
      color: var(--status-closed-fg);
      background: var(--status-closed-bg);
    }

    .col-action {
      width: 84px;
      text-align: right;
    }

    .btn-view {
      padding: 5px 12px;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }

    .btn-view:hover {
      background: var(--surface-muted);
      color: var(--text);
    }
  `,
})
export class IssueTableComponent {
  readonly issues = input.required<Issue[]>();
  readonly highlightedId = input<string | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly selectIssue = output<IssueSelectEvent>();

  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;

  shortId(id: string): string {
    return id.slice(0, 6).toUpperCase();
  }

  onSelect(id: string, event: MouseEvent): void {
    this.selectIssue.emit({
      id,
      triggerEl: event.currentTarget as HTMLElement,
    });
  }
}
