import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export type WorkflowStage = 'planning' | 'implementation' | 'review' | 'completed';

export interface WorkflowCheckpoint {
  task_id: string;
  stage: WorkflowStage;
  completed_stages: WorkflowStage[];
  plan_file: string | null;
  implementation_report: string | null;
  review_report: string | null;
  last_updated: string;
}

const VALID_STAGES: readonly WorkflowStage[] = [
  'planning',
  'implementation',
  'review',
  'completed',
];

function getCheckpointsDir(rootDir: string): string {
  return path.resolve(rootDir, '.ai-workflow/checkpoints');
}

function getCheckpointPath(taskId: string, rootDir: string): string {
  return path.join(getCheckpointsDir(rootDir), `${taskId}.json`);
}

function existingRelativeOrNull(relPath: string, rootDir: string): string | null {
  return fs.existsSync(path.resolve(rootDir, relPath)) ? relPath : null;
}

/**
 * Saves or updates a workflow checkpoint for the given task_id and stage.
 */
export function saveCheckpoint(
  taskId: string,
  stage: WorkflowStage,
  rootDir = process.cwd(),
): WorkflowCheckpoint {
  const dir = getCheckpointsDir(rootDir);
  fs.mkdirSync(dir, { recursive: true });

  const checkpointPath = getCheckpointPath(taskId, rootDir);
  let previous: WorkflowCheckpoint | null = null;
  if (fs.existsSync(checkpointPath)) {
    previous = JSON.parse(fs.readFileSync(checkpointPath, 'utf8')) as WorkflowCheckpoint;
  }

  const completed = new Set<WorkflowStage>(previous?.completed_stages ?? []);
  completed.add(stage);

  const planRel = `.ai-workflow/checkpoints/${taskId}.plan.json`;
  const reportRel = `.ai-workflow/checkpoints/${taskId}.report.json`;
  const reviewRel = `.ai-workflow/checkpoints/${taskId}.review.json`;

  const checkpoint: WorkflowCheckpoint = {
    task_id: taskId,
    stage,
    completed_stages: Array.from(completed),
    plan_file: existingRelativeOrNull(planRel, rootDir) ?? previous?.plan_file ?? null,
    implementation_report:
      existingRelativeOrNull(reportRel, rootDir) ?? previous?.implementation_report ?? null,
    review_report: existingRelativeOrNull(reviewRel, rootDir) ?? previous?.review_report ?? null,
    last_updated: new Date().toISOString(),
  };

  fs.writeFileSync(checkpointPath, `${JSON.stringify(checkpoint, null, 2)}\n`, 'utf8');
  return checkpoint;
}

/**
 * Loads an existing checkpoint for task_id, or throws if missing.
 */
export function loadCheckpoint(
  taskId: string,
  rootDir = process.cwd(),
): WorkflowCheckpoint {
  const checkpointPath = getCheckpointPath(taskId, rootDir);
  if (!fs.existsSync(checkpointPath)) {
    throw new Error(`Checkpoint not found for task "${taskId}" at ${checkpointPath}`);
  }
  return JSON.parse(fs.readFileSync(checkpointPath, 'utf8')) as WorkflowCheckpoint;
}

/**
 * Inspects git working tree status without mutating anything.
 */
export function getGitChangedFiles(rootDir = process.cwd()): string[] {
  try {
    const output = execFileSync('git', ['status', '--porcelain'], {
      cwd: rootDir,
      encoding: 'utf8',
    });
    return output
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line.length > 0);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return [`[git status unavailable: ${message}]`];
  }
}

export interface ResumeReport {
  checkpoint: WorkflowCheckpoint;
  gitChanges: string[];
}

/**
 * Loads checkpoint and inspects repository state for safe resume (never re-runs actions).
 */
export function resumeCheckpoint(
  taskId: string,
  rootDir = process.cwd(),
): ResumeReport {
  const checkpoint = loadCheckpoint(taskId, rootDir);
  const gitChanges = getGitChangedFiles(rootDir);
  return { checkpoint, gitChanges };
}

function main(): void {
  const [, , action, taskId, rawStage] = process.argv;

  if (!action || !taskId) {
    console.error(
      'Usage: tsx scripts/workflow/checkpoint.ts <save|show|resume> <task_id> [planning|implementation|review|completed]',
    );
    process.exit(1);
  }

  if (action === 'save') {
    if (!rawStage || !VALID_STAGES.includes(rawStage as WorkflowStage)) {
      console.error(`Invalid or missing stage. Expected one of: ${VALID_STAGES.join(', ')}`);
      process.exit(1);
    }
    const saved = saveCheckpoint(taskId, rawStage as WorkflowStage);
    console.log(`[CHECKPOINT SAVED] ${taskId} (stage: ${saved.stage})`);
    console.log(JSON.stringify(saved, null, 2));
    return;
  }

  if (action === 'show') {
    const cp = loadCheckpoint(taskId);
    console.log(JSON.stringify(cp, null, 2));
    return;
  }

  if (action === 'resume') {
    const { checkpoint, gitChanges } = resumeCheckpoint(taskId);
    console.log(`[CHECKPOINT RESUME] task_id=${checkpoint.task_id}`);
    console.log(`Current stage: ${checkpoint.stage}`);
    console.log(`Completed stages: ${checkpoint.completed_stages.join(', ') || 'none'}`);
    console.log(`Plan file: ${checkpoint.plan_file ?? 'none'}`);
    console.log(`Implementation report: ${checkpoint.implementation_report ?? 'none'}`);
    console.log(`Review report: ${checkpoint.review_report ?? 'none'}`);
    console.log(`Last updated: ${checkpoint.last_updated}`);
    if (gitChanges.length > 0) {
      console.log('Warning: workspace has uncommitted changes since/at checkpoint (verify before continuing):');
      for (const entry of gitChanges) {
        console.log(`  ${entry}`);
      }
    } else {
      console.log('Workspace clean (no uncommitted changes reported by git status --porcelain).');
    }
    console.log('Resume inspection complete. No actions were re-run automatically.');
    return;
  }

  console.error(`Unknown action "${action}". Expected save, show, or resume.`);
  process.exit(1);
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  try {
    main();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
