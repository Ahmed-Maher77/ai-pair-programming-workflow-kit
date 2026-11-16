import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  input,
  output,
  signal,
} from '@angular/core';
import { CreateIssuePayload, IssuePriority } from '../../../../core/models/issue.model';

@Component({
  selector: 'app-issue-form',
  standalone: true,
  template: `
    <div class="modal-backdrop" (click)="onBackdropClick($event)">
      <div
        class="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-issue-heading"
      >
        <div class="modal-header">
          <h2 id="create-issue-heading">New issue</h2>
          <button
            type="button"
            class="btn-close"
            aria-label="Close create issue form"
            [disabled]="pending()"
            (click)="cancelForm.emit()"
          >
            Close
          </button>
        </div>

        <form (submit)="onSubmit($event)" novalidate>
          <div class="form-field">
            <label for="create-title">Title <span aria-hidden="true">*</span></label>
            <input
              #titleInput
              id="create-title"
              type="text"
              [value]="title()"
              [attr.aria-invalid]="titleError() ? 'true' : null"
              [attr.aria-describedby]="titleError() ? 'create-title-error' : null"
              (input)="onTitleInput($event)"
            />
            @if (titleError()) {
              <p id="create-title-error" class="field-error" role="alert">
                {{ titleError() }}
              </p>
            }
          </div>

          <div class="form-field">
            <label for="create-description">Description</label>
            <textarea
              id="create-description"
              rows="4"
              [value]="description()"
              (input)="onDescriptionInput($event)"
            ></textarea>
          </div>

          <div class="form-field">
            <label for="create-priority">Priority <span aria-hidden="true">*</span></label>
            <select
              id="create-priority"
              [value]="priority()"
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

          <div class="form-actions">
            <button
              type="button"
              class="btn-secondary"
              [disabled]="pending()"
              (click)="cancelForm.emit()"
            >
              Cancel
            </button>
            <button type="submit" class="btn-primary" [disabled]="pending()">
              {{ pending() ? 'Creating...' : 'Create issue' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: `
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 100;
    }

    .modal-card {
      width: 100%;
      max-width: 480px;
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: 20px;
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }

    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
    }

    .form-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 14px;
    }

    label {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
    }

    input,
    select,
    textarea {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
    }

    textarea {
      resize: vertical;
    }

    .field-error {
      margin: 0;
      font-size: 12px;
      color: var(--error-text);
    }

    .api-error {
      margin-bottom: 14px;
      padding: 10px 12px;
      background: var(--error-bg);
      border: 1px solid var(--error-border);
      border-radius: var(--radius-sm);
      color: var(--error-text);
      font-size: 13px;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 16px;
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

    .btn-secondary,
    .btn-close {
      height: 36px;
      padding: 0 12px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      color: var(--text-primary);
      font-weight: 500;
      cursor: pointer;
    }

    .btn-primary:disabled,
    .btn-secondary:disabled,
    .btn-close:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  `,
})
export class IssueFormComponent implements AfterViewInit {
  @ViewChild('titleInput') private titleInput?: ElementRef<HTMLInputElement>;

  readonly pending = input<boolean>(false);
  readonly apiError = input<string | null>(null);

  readonly submitIssue = output<CreateIssuePayload>();
  readonly cancelForm = output<void>();

  readonly title = signal('');
  readonly description = signal('');
  readonly priority = signal<IssuePriority>('medium');
  readonly titleError = signal<string | null>(null);

  ngAfterViewInit(): void {
    this.titleInput?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.pending()) {
      this.cancelForm.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.pending()) {
      this.cancelForm.emit();
    }
  }

  onTitleInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.title.set(val);
    if (this.titleError()) {
      this.validateTitle(val);
    }
  }

  onDescriptionInput(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
  }

  onPriorityChange(event: Event): void {
    this.priority.set((event.target as HTMLSelectElement).value as IssuePriority);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.pending()) {
      return;
    }

    const trimmedTitle = this.validateTitle(this.title());
    if (trimmedTitle === null) {
      this.titleInput?.nativeElement.focus();
      return;
    }

    this.submitIssue.emit({
      title: trimmedTitle,
      description: this.description().trim(),
      priority: this.priority(),
    });
  }

  private validateTitle(raw: string): string | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      this.titleError.set('Title is required.');
      return null;
    }
    if (trimmed.length < 3 || trimmed.length > 120) {
      this.titleError.set('Title must be between 3 and 120 characters.');
      return null;
    }
    this.titleError.set(null);
    return trimmed;
  }
}
