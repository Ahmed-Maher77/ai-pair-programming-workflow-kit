import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PrGateReport } from '../adlc/pr-checks.js';
import { readProvenanceLog, type ProvenanceLogEntry } from '../adlc/provenance.js';
import type { DriftReport } from './drift.js';
import type { ComplianceReport } from './rules.js';

export interface DashboardInput {
  compliance: ComplianceReport;
  drift?: DriftReport | null;
  prGate?: PrGateReport | null;
  provenance?: ProvenanceLogEntry[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function badgeClass(status: string): string {
  const lower = status.toLowerCase();
  if (lower === 'pass' || lower === 'passed' || lower === 'resolved') return 'badge-pass';
  if (lower === 'warn' || lower === 'warning' || lower === 'active') return 'badge-warn';
  return 'badge-fail';
}

function buildDriftSvg(drift: DriftReport): string {
  if (drift.timeline.length === 0) {
    return '<p class="muted">No commits analyzed in drift window.</p>';
  }

  const width = 720;
  const height = 220;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    1,
    ...drift.timeline.map((t) => Math.max(t.errors + t.warnings, 1)),
  );
  const count = drift.timeline.length;
  const barSlot = plotW / count;
  const barWidth = Math.max(12, Math.min(44, barSlot * 0.56));

  const bars = drift.timeline
    .map((snap, idx) => {
      const total = snap.errors + snap.warnings;
      const x = padLeft + idx * barSlot + (barSlot - barWidth) / 2;
      const warnH = (snap.warnings / maxVal) * plotH;
      const errH = (snap.errors / maxVal) * plotH;
      const warnY = padTop + plotH - warnH;
      const errY = warnY - errH;
      const labelX = x + barWidth / 2;

      return [
        `<g>`,
        `<rect x="${x.toFixed(1)}" y="${warnY.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${warnH.toFixed(1)}" fill="#d97706" rx="3"><title>${escapeHtml(snap.shortSha)}: ${snap.warnings} warning(s)</title></rect>`,
        `<rect x="${x.toFixed(1)}" y="${errY.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${errH.toFixed(1)}" fill="#dc2626" rx="3"><title>${escapeHtml(snap.shortSha)}: ${snap.errors} error(s)</title></rect>`,
        `<text x="${labelX.toFixed(1)}" y="${(padTop + plotH + 16).toFixed(1)}" text-anchor="middle" font-size="11" fill="#475569">${escapeHtml(snap.shortSha)}</text>`,
        `<text x="${labelX.toFixed(1)}" y="${Math.max(14, errY - 5).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="#0f172a">${total}</text>`,
        `</g>`,
      ].join('');
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="Architecture violations per commit">
    <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" stroke="#cbd5e1" stroke-width="1.5" />
    <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#cbd5e1" stroke-width="1.5" />
    <text x="${padLeft - 8}" y="${padTop + 4}" text-anchor="end" font-size="11" fill="#64748b">${maxVal}</text>
    <text x="${padLeft - 8}" y="${padTop + plotH}" text-anchor="end" font-size="11" fill="#64748b">0</text>
    ${bars}
  </svg>`;
}

/**
 * Renders a self-contained static HTML compliance dashboard from compliance, drift, PR gate, and provenance JSON.
 */
export function generateDashboardHtml(input: DashboardInput): string {
  const { compliance, drift, prGate, provenance = [] } = input;
  const generatedAt = escapeHtml(compliance.generatedAt);

  const ruleRows = compliance.rules
    .map(
      (r) => `<tr>
        <td><code>${escapeHtml(r.ruleId)}</code></td>
        <td><strong>${escapeHtml(r.title)}</strong><div class="muted">${escapeHtml(r.name)}</div></td>
        <td><span class="badge ${badgeClass(r.status)}">${escapeHtml(r.status.toUpperCase())}</span></td>
        <td class="num">${r.filesChecked}</td>
        <td class="num">${r.errorCount}</td>
        <td class="num">${r.warningCount}</td>
      </tr>`,
    )
    .join('\n');

  const activeFindingsHtml =
    compliance.violations.length === 0
      ? '<p class="muted">No active architecture violations.</p>'
      : `<table>
          <thead><tr><th>Rule</th><th>Severity</th><th>Location</th><th>Message</th></tr></thead>
          <tbody>
            ${compliance.violations
              .map(
                (v) => `<tr>
                  <td><code>${escapeHtml(v.ruleId)}</code></td>
                  <td><span class="badge ${badgeClass(v.severity)}">${escapeHtml(v.severity.toUpperCase())}</span></td>
                  <td><code>${escapeHtml(`${v.file}:${v.line}`)}</code></td>
                  <td>${escapeHtml(v.message)}</td>
                </tr>`,
              )
              .join('\n')}
          </tbody>
        </table>`;

  const driftSection = drift
    ? `<section class="card">
        <h2>Architecture Drift Detection (<code>${escapeHtml(drift.branch)}</code>, last ${drift.commitsAnalyzed} commit(s))</h2>
        <p class="muted">Active in HEAD: <strong>${drift.activeViolationCount}</strong> | Resolved in window: <strong>${drift.resolvedViolationCount}</strong> | Legend: <span class="swatch-warn"></span> Warnings <span class="swatch-err"></span> Errors</p>
        ${buildDriftSvg(drift)}
        <table>
          <thead><tr><th>Rule</th><th>Severity</th><th>Location</th><th>First Seen</th><th>Last Seen</th><th>Status</th></tr></thead>
          <tbody>
            ${
              drift.violations.length === 0
                ? '<tr><td colspan="6" class="muted">No violations recorded in window.</td></tr>'
                : drift.violations
                    .map(
                      (v) => `<tr>
                        <td><code>${escapeHtml(v.ruleId)}</code></td>
                        <td><span class="badge ${badgeClass(v.severity)}">${escapeHtml(v.severity.toUpperCase())}</span></td>
                        <td><code>${escapeHtml(`${v.file}:${v.line}`)}</code></td>
                        <td><code>${escapeHtml(v.firstSeenShort)}</code> (${escapeHtml(v.firstSeenDate.slice(0, 10))})<div class="muted">${escapeHtml(v.firstSeenSubject)}</div></td>
                        <td><code>${escapeHtml(v.lastSeenShort)}</code></td>
                        <td><span class="badge ${badgeClass(v.stillPresent ? 'active' : 'resolved')}">${v.stillPresent ? 'ACTIVE' : 'RESOLVED'}</span></td>
                      </tr>`,
                    )
                    .join('\n')
            }
          </tbody>
        </table>
      </section>`
    : '';

  const prGateSection = prGate
    ? `<section class="card">
        <h2>PR Governance &amp; Security Gate (<code>${escapeHtml(prGate.base)}...${escapeHtml(prGate.head)}</code>)</h2>
        <p>Verdict: <span class="badge ${badgeClass(prGate.passed ? 'passed' : 'failed')}">${prGate.passed ? 'PASSED' : 'FAILED'}</span></p>
        <table>
          <thead><tr><th>Check</th><th>Status</th><th>Summary</th></tr></thead>
          <tbody>
            ${prGate.checks
              .map(
                (c) => `<tr>
                  <td>${escapeHtml(c.name)}</td>
                  <td><span class="badge ${badgeClass(c.status)}">${escapeHtml(c.status.toUpperCase())}</span></td>
                  <td>${escapeHtml(c.summary)}</td>
                </tr>`,
              )
              .join('\n')}
          </tbody>
        </table>
      </section>`
    : '';

  const provenanceSection =
    provenance.length > 0
      ? `<section class="card">
          <h2>AI Provenance Ledger (<code>.ai-workflow/provenance.jsonl</code>)</h2>
          <p class="muted">Recorded commits: <strong>${provenance.length}</strong> | AI-assisted commits: <strong>${provenance.filter((p) => p.aiAssisted).length}</strong></p>
          <table>
            <thead><tr><th>Commit</th><th>Subject</th><th>AI-Assisted</th><th>AI-Tool</th><th>Human-Reviewed-By</th><th>Checklist</th></tr></thead>
            <tbody>
              ${provenance
                .map(
                  (p) => `<tr>
                    <td><code>${escapeHtml(p.commit.slice(0, 7))}</code></td>
                    <td>${escapeHtml(p.subject)}</td>
                    <td>${p.aiAssisted ? 'yes' : 'no'}</td>
                    <td>${escapeHtml(p.aiTool ?? 'none')}</td>
                    <td>${escapeHtml(p.humanReviewedBy ?? '—')}</td>
                    <td><code>${escapeHtml(p.adlcChecklist)}</code></td>
                  </tr>`,
                )
                .join('\n')}
            </tbody>
          </table>
        </section>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Architecture &amp; ADLC Compliance Dashboard</title>
  <style>
    :root { --bg: #f8fafc; --card: #ffffff; --text: #0f172a; --muted: #64748b; --border: #e2e8f0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    main { max-width: 1120px; margin: 0 auto; padding: 28px 20px 48px; }
    header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 1.6rem; }
    h2 { margin-top: 0; font-size: 1.15rem; }
    .muted { color: var(--muted); font-size: 0.88rem; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-bottom: 22px; }
    .kpi { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
    .kpi .label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi .value { font-size: 1.65rem; font-weight: 700; margin-top: 4px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 18px 20px; margin-bottom: 20px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td { text-align: left; padding: 10px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.03em; color: var(--muted); }
    td.num, th.num { text-align: right; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.86em; background: #f1f5f9; padding: 2px 5px; border-radius: 4px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; }
    .badge-pass { background: #dcfce7; color: #166534; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .badge-fail { background: #fee2e2; color: #991b1b; }
    .swatch-warn, .swatch-err { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin: 0 4px 0 10px; vertical-align: middle; }
    .swatch-warn { background: #d97706; }
    .swatch-err { background: #dc2626; }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Architecture &amp; ADLC Compliance Dashboard</h1>
        <div class="muted">Generated ${generatedAt}</div>
      </div>
      <span class="badge ${badgeClass(compliance.passed ? 'passed' : 'failed')}">${compliance.passed ? 'COMPLIANT (0 ERRORS)' : 'NON-COMPLIANT'}</span>
    </header>

    <section class="kpis">
      <div class="kpi"><div class="label">Files Checked</div><div class="value">${compliance.summary.totalFilesChecked}</div></div>
      <div class="kpi"><div class="label">Rules Passing</div><div class="value">${compliance.summary.passedRules} / ${compliance.summary.totalRules}</div></div>
      <div class="kpi"><div class="label">Errors</div><div class="value">${compliance.summary.errorCount}</div></div>
      <div class="kpi"><div class="label">Warnings</div><div class="value">${compliance.summary.warningCount}</div></div>
      <div class="kpi"><div class="label">Drift Commits</div><div class="value">${drift ? drift.commitsAnalyzed : 0}</div></div>
    </section>

    <section class="card">
      <h2>Policy-as-Code Rule Breakdown</h2>
      <table>
        <thead><tr><th>Rule ID</th><th>Rule</th><th>Status</th><th class="num">Files</th><th class="num">Errors</th><th class="num">Warnings</th></tr></thead>
        <tbody>${ruleRows}</tbody>
      </table>
    </section>

    <section class="card">
      <h2>Current Findings</h2>
      ${activeFindingsHtml}
    </section>

    ${driftSection}
    ${prGateSection}
    ${provenanceSection}
  </main>
</body>
</html>
`;
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function parseArgs(argv: string[]): { reportsDir: string; outDir: string } {
  let reportsDir = 'reports';
  let outDir = 'reports';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--reports-dir' && argv[i + 1]) {
      reportsDir = argv[++i] ?? reportsDir;
    } else if (argv[i] === '--out-dir' && argv[i + 1]) {
      outDir = argv[++i] ?? outDir;
    }
  }
  return { reportsDir, outDir };
}

function main(): void {
  const { reportsDir, outDir } = parseArgs(process.argv.slice(2));
  const reportsAbs = path.resolve(process.cwd(), reportsDir);
  const compliancePath = path.join(reportsAbs, 'compliance-report.json');
  const compliance = readJsonIfExists<ComplianceReport>(compliancePath);
  if (!compliance) {
    console.error(
      `Missing ${path.relative(process.cwd(), compliancePath)}. Run "npm run compliance:report" first.`,
    );
    process.exit(1);
  }

  const drift = readJsonIfExists<DriftReport>(path.join(reportsAbs, 'drift-report.json'));
  const prGate = readJsonIfExists<PrGateReport>(path.join(reportsAbs, 'pr-gate-report.json'));
  const provenance = readProvenanceLog(process.cwd());

  const html = generateDashboardHtml({ compliance, drift, prGate, provenance });
  const outDirAbs = path.resolve(process.cwd(), outDir);
  fs.mkdirSync(outDirAbs, { recursive: true });
  const outPath = path.join(outDirAbs, 'compliance-dashboard.html');
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`[DASHBOARD] Wrote static HTML compliance dashboard to ${path.relative(process.cwd(), outPath)}`);
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
