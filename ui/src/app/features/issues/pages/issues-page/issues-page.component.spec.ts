import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Issue } from '../../../../core/models/issue.model';
import { IssuesPageComponent } from './issues-page.component';

describe('IssuesPageComponent', () => {
  let fixture: ComponentFixture<IssuesPageComponent>;
  let httpMock: HttpTestingController;

  const issuesFixture: Issue[] = [
    {
      id: 'i-1',
      title: 'Fix login redirect',
      description: 'OAuth callback fails on Safari',
      status: 'open',
      priority: 'high',
      createdAt: '2026-11-16T10:00:00.000Z',
    },
    {
      id: 'i-2',
      title: 'Update README',
      description: 'Document local setup',
      status: 'closed',
      priority: 'low',
      createdAt: '2026-11-15T10:00:00.000Z',
    },
  ];

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [IssuesPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(IssuesPageComponent);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      httpMock.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  function flushInitialLoad(
    issues: Issue[] = issuesFixture,
    summary = { total: 2, open: 1, closed: 1 },
  ): void {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading issues...');

    httpMock.expectOne('/api/issues').flush(issues);
    httpMock.expectOne('/api/issues/summary').flush(summary);
    fixture.detectChanges();
  }

  function getTabButton(label: string): HTMLButtonElement {
    const tabs = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLButtonElement>,
    );
    const match = tabs.find((tab) =>
      tab.querySelector('.tab-label')?.textContent?.trim() === label,
    );
    if (!match) {
      throw new Error(`Tab "${label}" not found`);
    }
    return match;
  }

  it('renders loading state, then issues and full-dataset tab counts from API data', () => {
    flushInitialLoad(issuesFixture, { total: 5, open: 2, closed: 1 });

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Issues');
    expect(text).toContain('Counts cover all issues');
    expect(text).toContain('Fix login redirect');
    expect(text).toContain('Update README');
    expect(text).toContain('1\u20132 of 2');

    expect(getTabButton('All').querySelector('.tab-chip')?.textContent?.trim()).toBe('5');
    expect(getTabButton('Open').querySelector('.tab-chip')?.textContent?.trim()).toBe('2');
    expect(getTabButton('In progress').querySelector('.tab-chip')?.textContent?.trim()).toBe('2');
    expect(getTabButton('Closed').querySelector('.tab-chip')?.textContent?.trim()).toBe('1');

    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
  });

  it('renders the three distinct empty states', () => {
    flushInitialLoad([], { total: 0, open: 0, closed: 0 });
    expect(fixture.nativeElement.textContent).toContain('No issues exist yet.');

    const searchInput = fixture.nativeElement.querySelector(
      '#issue-search',
    ) as HTMLInputElement;
    searchInput.value = 'missing';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    httpMock.expectOne('/api/issues?search=missing').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No issues match "missing".');

    getTabButton('Open').click();
    httpMock.expectOne('/api/issues?search=missing&status=open').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'No results match the current filters.',
    );
  });

  it('shows API error and retries when Retry is clicked', () => {
    fixture.detectChanges();
    httpMock
      .expectOne('/api/issues')
      .flush({ error: { message: 'Database unavailable' } }, { status: 500, statusText: 'Error' });
    httpMock.expectOne('/api/issues/summary').flush({ total: 0, open: 0, closed: 0 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'A server error occurred. Please try again.',
    );

    const retryBtn = fixture.nativeElement.querySelector('.btn-retry') as HTMLButtonElement;
    retryBtn.click();

    httpMock.expectOne('/api/issues').flush(issuesFixture);
    httpMock.expectOne('/api/issues/summary').flush({ total: 2, open: 1, closed: 1 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Fix login redirect');
  });

  it('reloads dashboard when Refresh button is clicked', () => {
    flushInitialLoad();

    const refreshBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Refresh"]',
    ) as HTMLButtonElement;
    refreshBtn.click();

    httpMock.expectOne('/api/issues').flush(issuesFixture);
    httpMock.expectOne('/api/issues/summary').flush({ total: 2, open: 1, closed: 1 });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('filters by status tab, priority, search and restores list on Clear filters', () => {
    flushInitialLoad();

    const openTab = getTabButton('Open');
    openTab.click();
    httpMock.expectOne('/api/issues?status=open').flush([issuesFixture[0]]);
    fixture.detectChanges();
    expect(openTab.getAttribute('aria-selected')).toBe('true');

    const prioritySelect = fixture.nativeElement.querySelector(
      '#issue-priority-filter',
    ) as HTMLSelectElement;
    prioritySelect.value = 'high';
    prioritySelect.dispatchEvent(new Event('change'));
    httpMock.expectOne('/api/issues?status=open&priority=high').flush([issuesFixture[0]]);
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      '#issue-search',
    ) as HTMLInputElement;
    searchInput.value = 'oauth';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    httpMock
      .expectOne('/api/issues?search=oauth&status=open&priority=high')
      .flush([issuesFixture[0]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);

    const clearBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === 'Clear filters')!;
    clearBtn.click();

    httpMock.expectOne('/api/issues').flush(issuesFixture);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(getTabButton('All').getAttribute('aria-selected')).toBe('true');
  });

  it('validates required title in create form and refreshes list after creation', () => {
    flushInitialLoad();

    const newBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === 'New issue')!;
    newBtn.click();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Title is required.');

    const titleInput = fixture.nativeElement.querySelector('#create-title') as HTMLInputElement;
    titleInput.value = 'New dashboard bug';
    titleInput.dispatchEvent(new Event('input'));

    const descInput = fixture.nativeElement.querySelector(
      '#create-description',
    ) as HTMLTextAreaElement;
    descInput.value = 'Happens on load';
    descInput.dispatchEvent(new Event('input'));

    const prioritySelect = fixture.nativeElement.querySelector(
      '#create-priority',
    ) as HTMLSelectElement;
    prioritySelect.value = 'high';
    prioritySelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    form.dispatchEvent(new Event('submit'));
    const postReq = httpMock.expectOne('/api/issues');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      title: 'New dashboard bug',
      description: 'Happens on load',
      priority: 'high',
    });

    const created: Issue = {
      id: 'i-3',
      title: 'New dashboard bug',
      description: 'Happens on load',
      status: 'open',
      priority: 'high',
      createdAt: '2026-11-16T12:00:00.000Z',
    };
    postReq.flush(created);

    httpMock.expectOne('/api/issues').flush([created, ...issuesFixture]);
    httpMock.expectOne('/api/issues/summary').flush({ total: 3, open: 2, closed: 1 });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#create-title')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('New dashboard bug');
  });

  it('opens issue details, submits status and priority updates, and preserves filters', () => {
    flushInitialLoad();

    const openTab = getTabButton('Open');
    openTab.click();
    httpMock.expectOne('/api/issues?status=open').flush([issuesFixture[0]]);
    fixture.detectChanges();

    const viewBtn = fixture.nativeElement.querySelector('.btn-view') as HTMLButtonElement;
    viewBtn.click();
    fixture.detectChanges();

    const getReq = httpMock.expectOne('/api/issues/i-1');
    expect(getReq.request.method).toBe('GET');
    getReq.flush(issuesFixture[0]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('OAuth callback fails on Safari');

    const detailsStatus = fixture.nativeElement.querySelector(
      '#details-status',
    ) as HTMLSelectElement;
    detailsStatus.value = 'closed';
    detailsStatus.dispatchEvent(new Event('change'));

    const detailsPriority = fixture.nativeElement.querySelector(
      '#details-priority',
    ) as HTMLSelectElement;
    detailsPriority.value = 'medium';
    detailsPriority.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const editForm = fixture.nativeElement.querySelector('.edit-form') as HTMLFormElement;
    editForm.dispatchEvent(new Event('submit'));

    const patchReq = httpMock.expectOne('/api/issues/i-1');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ status: 'closed', priority: 'medium' });

    const updated: Issue = {
      ...issuesFixture[0],
      status: 'closed',
      priority: 'medium',
    };
    patchReq.flush(updated);

    httpMock.expectOne('/api/issues?status=open').flush([]);
    httpMock.expectOne('/api/issues/summary').flush({ total: 2, open: 0, closed: 2 });
    fixture.detectChanges();

    // Filter selection preserved while details open and after closing
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.details-panel')).toBeNull();
    expect(openTab.getAttribute('aria-selected')).toBe('true');
  });
});
