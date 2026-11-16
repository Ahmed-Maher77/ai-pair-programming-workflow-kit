# Issue Tracker UI

## Running Locally

Start both the Express API and the Angular dev server:

```bash
# Terminal 1: Express API on http://localhost:3000
npm run dev

# Terminal 2: Angular UI on http://localhost:4200
npm run dev:ui
```

Then open [http://localhost:4200](http://localhost:4200) (redirects to `/issues`).

`ui/proxy.conf.json` proxies `/api/*` requests to `http://localhost:3000` with `pathRewrite` stripping the `/api` prefix, so no CORS configuration is needed on the API.

## Architectural Deviations

- **Express backend retained instead of NestJS:** `Issue_Tracker_UI_SPEC.md` originally suggested NestJS, but the project retains the existing tested Express 4 + `node:sqlite` REST API. Only the two endpoints required by the UI (`GET /issues?search=` and `GET /issues/summary`) were added.
- **Angular 21 CLI:** `@angular/cli@21` was used for `ui/` because `@angular/cli@22.2.7` requires Node.js `>=24.15.0` while the local environment runs `v24.13.0`. Standalone components, signals, and Vitest (`@angular/build:unit-test`) are used as specified.

## API Additions & Summary Count Rules

- **`GET /issues?search=<text>`**: Performs a case-insensitive substring match against `title` OR `description` using parameterised `LIKE ? ESCAPE '\'` with `\`, `%`, and `_` escaped. Leading/trailing whitespace is trimmed, empty searches are ignored, and values longer than 200 characters return `400 VALIDATION_ERROR`. Combinable with `status`, `priority`, and `sort`.
- **`GET /issues/summary`**: Registered before `GET /issues/:id` and returns `{ total, open, closed }` computed over the entire `issues` table (ignoring any active list filters):
  - `total`: `COUNT(*)` across all issues regardless of status (includes `open`, `in_progress`, and `closed`).
  - `open`: count of issues where `status = 'open'`.
  - `closed`: count of issues where `status = 'closed'`.

## Frontend Component Map (`ui/src/app/`)

| Path | Responsibility |
| --- | --- |
| `app.html` / `app.css` | Left navigation rail (`app-shell`) with brand mark and active **Issues** link (`/issues`) |
| `core/models/issue.model.ts` | Domain types (`Issue`, `IssueSummary`, `IssueQueryParams`, payloads) and display labels |
| `core/services/issue-api.service.ts` | Typed `HttpClient` wrapper calling `/api/issues` and `/api/issues/summary` |
| `features/issues/services/issues.store.ts` | Signal-based feature store managing list, summary, debounced search (~300ms), filters, selection, form visibility, loading, and error states |
| `features/issues/pages/issues-page/` | Header (title, centred debounced search, refresh, **New issue**), full-dataset status tabs (**All**, **Open**, **In progress**, **Closed**), empty/loading/error states, and focus restoration |
| `features/issues/components/issue-filters/` | Toolbar row with Priority filter select, Clear filters button, and visible issue count |
| `features/issues/components/issue-table/` | Responsive horizontally scrollable table (Issue ID, Subject, Created, Priority text, Status pill, View action) |
| `features/issues/components/issue-form/` | Create issue dialog with title validation (`aria-describedby`) and pending/error handling |
| `features/issues/components/issue-details/` | Accessible side-panel dialog (`Escape` to close, focus management) with Status/Priority editing |

## Design adaptation

The UI visual design adapts the target reference layout to the data and scope defined in `Issue_Tracker_UI_SPEC.md`. The following elements from the reference image were intentionally omitted because this application has no backing data or behaviour for them and the spec excludes non-functional controls, assignment, and pagination:

- **"From" and "Assigned to" columns:** Issues in this tracker have no reporter or assignee fields.
- **Row checkboxes, "2 Selected", and bulk-action icons:** Bulk selection and batch actions are out of scope.
- **Pagination arrows:** All matching issues are returned in a single list; only the visible count (`1–N of N`) is shown.
- **Extra left-rail navigation icons and user avatar:** Only the single functional **Issues** (`/issues`) route exists.

## Manual E2E Smoke Flow (Spec §13)

1. Start the API (`npm run dev`, optionally `npm run seed`) and UI (`npm run dev:ui`), then open `http://localhost:4200/issues`.
2. Verify issues and the full-dataset status tab counts (**All**, **Open**, **In progress**, **Closed**) load from the API.
3. Click the **Open** status tab and select **High** in **Priority**, and verify the table updates via `GET /issues?status=open&priority=high`. Click **Clear filters** to restore the full list.
4. Click **New issue**, submit an empty title to verify inline validation, then enter a valid title, description, and priority and submit. Verify the form closes, conflicting filters clear if needed, and the new issue appears highlighted.
5. Click **View** on the issue to open the details side panel, change **Status** (e.g. to `In progress` or `Closed`), and click **Save changes**.
6. Refresh the browser (`F5`) and verify the updated status and tab counts persisted in SQLite.
