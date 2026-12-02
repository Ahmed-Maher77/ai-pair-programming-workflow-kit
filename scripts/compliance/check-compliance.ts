import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  evaluateDirectory,
  formatComplianceMarkdown,
} from './rules.js';

interface ComplianceCliOptions {
  outDir: string | null;
  strict: boolean;
}

function parseArgs(argv: string[]): ComplianceCliOptions {
  let outDir: string | null = null;
  let strict = false;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir' && argv[i + 1]) {
      outDir = argv[++i] ?? null;
    } else if (argv[i] === '--strict') {
      strict = true;
    }
  }
  return { outDir, strict };
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const report = evaluateDirectory(process.cwd());

  console.log(
    `[COMPLIANCE CHECK] Files=${report.summary.totalFilesChecked} | Rules=${report.summary.totalRules} (pass=${report.summary.passedRules}, warn=${report.summary.warnedRules}, fail=${report.summary.failedRules}) | Errors=${report.summary.errorCount}, Warnings=${report.summary.warningCount}`,
  );
  for (const rule of report.rules) {
    console.log(
      `  - ${rule.ruleId} (${rule.name}): ${rule.status.toUpperCase()} [files=${rule.filesChecked}, errors=${rule.errorCount}, warnings=${rule.warningCount}]`,
    );
  }
  for (const v of report.violations) {
    const logger = v.severity === 'error' ? console.error : console.warn;
    logger(`    [${v.severity.toUpperCase()}] ${v.ruleId} ${v.file}:${v.line} — ${v.message}`);
  }

  if (options.outDir) {
    const outDirAbs = path.resolve(process.cwd(), options.outDir);
    fs.mkdirSync(outDirAbs, { recursive: true });
    const jsonPath = path.join(outDirAbs, 'compliance-report.json');
    const mdPath = path.join(outDirAbs, 'compliance-report.md');
    fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    fs.writeFileSync(mdPath, formatComplianceMarkdown(report), 'utf8');
    console.log(
      `Reports written to ${path.relative(process.cwd(), jsonPath)} and ${path.relative(process.cwd(), mdPath)}`,
    );
  }

  if (!report.passed || (options.strict && report.summary.warningCount > 0)) {
    process.exit(1);
  }
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
