import { DatePipe } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import {
  Issue,
  IssuePriority,
  IssueStatus,
  PRIORITY_LABELS,
  STATUS_LABELS,
  UpdateIssuePayload,
} from '../../../../core/models/issue.model';

@Component({
  selector: 'app-issue-details',
  standalone: true,
  imports: [DatePipe],
  template: `
    <div class="panel-backdrop" (click)="onBackdropClick($event)">
      <aside
        #panelRoot
        class="details-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="details-heading"
        tabindex="-1"
      >
        <div class="panel-header">
          <h2 id="details-heading">Issue details</h2>
          <button
            #closeButton
            type="button"
            class="btn-close"
            (click)="closePanel.emit()"
          >
            Close
          </button>
        </div>

        @if (loading()) {
          <p class="panel-loading" role="status">Loading issue details...</p>
        } @else if (issue(); as item) {
          <div class="panel-body">
            <h3 class="issue-title">{{ item.title }}</h3>
            <p class="issue-meta">
              Created {{ item.createdAt | date: 'medium' }}
            </p>

            <div class="current-badges">
              <span class="badge status-{{ item.status }}">
                {{ statusLabels[item.status] }}
              </span>
              <span class="badge priority-{{ item.priority }}">
                {{ priorityLabels[item.priority] }}
              </span>
            </div>

            <div class="detail-section">
              <div class="section-label">Description</div>
              @if (item.description) {
                <p class="issue-description">{{ item.description }}</p>
              } @else {
                <p class="issue-description empty-desc">No description provided.</p>
              }
            </div>

            <form class="edit-form" (submit)="onSave($event)">
              <div class="form-field">
                <label for="details-status">Status</label>
                <select
                  id="details-status"
                  [value]="draftStatus()"
                  (change)="onStatusChange($event)"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In progress</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div class="form-field">
                <label for="details-priority">Priority</label>
                <select
                  id="details-priority"
                  [value]="draftPriority()"
                  (change)="onPriorityChange($event)"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              @if (apiError()) {
                <div class="api-error" role="alert">
                  {{ apiError() }}
                </div>
              }

              <div class="panel-actions">
                <button
                  type="submit"
                  class="btn-primary"
                  [disabled]="pending() || !hasChanges()"
                >
                  {{ pending() ? 'Saving...' : 'Save changes' }}
                </button>
              </div>
            </form>
          </div>
        } @else if (apiError()) {
          <div class="api-error" role="alert">
            {{ apiError() }}
          </div>
        }
      </aside>
    </div>
  `,
  styles: `
    .panel-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.25);
      display: flex;
      justify-content: flex-end;
      z-index: 90;
    }

    .details-panel {
      width: 420px;
      max-width: 100%;
      height: 100%;
      background: var(--bg-surface);
      border-left: 1px solid var(--border-color);
      padding: 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    @media (max-width: 640px) {
      .details-panel {
        width: 100%;
        border-left: none;
      }
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid var(--border-color);
      padding-bottom: 12px;
    }

    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }

    .issue-title {
      margin: 0 0 4px 0;
      font-size: 18px;
      font-weight: 600;
    }

    .issue-meta {
      margin: 0 0 12px 0;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .current-badges {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }

    .badge {
      display: inline-block;
      padding: 2px 8px;
      font-size: 12px;
      font-weight: 600;
      border-radius: var(--radius-sm);
      border: 1px solid transparent;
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

    .detail-section {
      margin-bottom: 18px;
    }

    .section-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
      margin-bottom: 4px;
    }

    .issue-description {
      margin: 0;
      white-space: pre-wrap;
      color: var(--text-primary);
    }

    .empty-desc {
      color: var(--text-muted);
      font-style: italic;
    }

    .edit-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-top: 14px;
      border-top: 1px solid var(--border-color);
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
    }

    select {
      height: 36px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
    }

    .api-error {
      padding: 10px 12px;
      background: var(--error-bg);
      border: 1px solid var(--error-border);
      border-radius: var(--radius-sm);
      color: var(--error-text);
      font-size: 13px;
    }

    .panel-actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 4px;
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

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-primary-hover);
    }

    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .btn-close {
      height: 32px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
      font-weight: 500;
      cursor: pointer;
    }
  `,
})
export class IssueDetailsComponent implements AfterViewInit {
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;

  readonly issue = input<Issue | null>(null);
  readonly loading = input<boolean>(false);
  readonly pending = input<boolean>(false);
  readonly apiError = input<string | null>(null);

  readonly saveChanges = output<{ id: string; payload: UpdateIssuePayload }>();
  readonly closePanel = output<void>();

  readonly draftStatus = signal<IssueStatus>('open');
  readonly draftPriority = signal<IssuePriority>('medium');

  readonly statusLabels = STATUS_LABELS;
  readonly priorityLabels = PRIORITY_LABELS;

  constructor() {
    effect(() => {
      const current = this.issue();
      if (current) {
        this.draftStatus.set(current.status);
        this.draftPriority.set(current.priority);
      }
    });
  }

  ngAfterViewInit(): void {
    this.closeButton?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closePanel.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closePanel.emit();
    }
  }

  onStatusChange(event: Event): void {
    this.draftStatus.set((event.target as HTMLSelectElement).value as IssueStatus);
  }

  onPriorityChange(event: Event): void {
    this.draftPriority.set((event.target as HTMLSelectElement).value as IssuePriority);
  }

  hasChanges(): boolean {
    const current = this.issue();
    if (!current) {
      return false;
    }
    return (
      this.draftStatus() !== current.status ||
      this.draftPriority() !== current.priority
    );
  }

  onSave(event: Event): void {
    event.preventDefault();
    const current = this.issue();
    if (!current || this.pending() || !this.hasChanges()) {
      return;
    }
    this.saveChanges.emit({
      id: current.id,
      payload: {
        status: this.draftStatus(),
        priority: this.draftPriority(),
      },
    });
  }
}
