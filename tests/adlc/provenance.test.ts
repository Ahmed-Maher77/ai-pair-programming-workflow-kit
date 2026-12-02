import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { installHooks } from '../../scripts/adlc/install-hooks.js';
import {
  PROVENANCE_LOG_REL_PATH,
  appendProvenanceEntry,
  parseCommitTrailers,
  readProvenanceLog,
  scanFileProvenanceMarkers,
  validateCommitMessage,
} from '../../scripts/adlc/provenance.js';

describe('ADLC provenance & commit-msg validation', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('accepts a valid AI-assisted commit message with checklist and human review trailers', () => {
    const msg = [
      'Add priority sorting endpoint',
      '',
      '# Please enter the commit message for your changes.',
      'ADLC-Checklist: verified',
      'AI-Assisted: yes',
      'AI-Tool: antigravity',
      'Human-Reviewed-By: Ahmed Maher',
    ].join('\n');

    const result = validateCommitMessage(msg);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.aiAssisted).toBe(true);
    expect(result.aiTool).toBe('antigravity');
    expect(result.humanReviewedBy).toBe('Ahmed Maher');
    expect(result.checklist).toBe('verified');
  });

  it('accepts a valid non-AI commit message with checklist item tokens', () => {
    const msg = [
      'Update README prerequisites',
      '',
      'ADLC-Checklist: tests, typecheck, scope',
      'AI-Assisted: no',
    ].join('\n');

    const result = validateCommitMessage(msg);
    expect(result.valid).toBe(true);
    expect(result.aiAssisted).toBe(false);
    expect(result.aiTool).toBeNull();
  });

  it('rejects commit messages missing ADLC-Checklist or AI-Assisted trailers', () => {
    const result = validateCommitMessage('Quick fix without trailers');
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('ADLC-Checklist'))).toBe(true);
    expect(result.errors.some((e) => e.includes('AI-Assisted'))).toBe(true);
  });

  it('rejects AI-assisted commit missing AI-Tool or Human-Reviewed-By', () => {
    const msg = [
      'Add feature',
      '',
      'ADLC-Checklist: verified',
      'AI-Assisted: yes',
      'AI-Tool: TBD',
    ].join('\n');

    const result = validateCommitMessage(msg);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('AI-Tool'))).toBe(true);
    expect(result.errors.some((e) => e.includes('Human-Reviewed-By'))).toBe(true);
  });

  it('rejects AI Co-authored-by attribution lines', () => {
    const msg = [
      'Add feature',
      '',
      'Co-authored-by: Claude <noreply@anthropic.com>',
      'ADLC-Checklist: verified',
      'AI-Assisted: yes',
      'AI-Tool: claude-code',
      'Human-Reviewed-By: Ahmed Maher',
    ].join('\n');

    const result = validateCommitMessage(msg);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Prohibited AI Co-authored-by'))).toBe(true);
  });

  it('parses trailers ignoring git scissor comments', () => {
    const msg = [
      'Fix validation edge case',
      '',
      'ADLC-Checklist: verified',
      'AI-Assisted: no',
      '# ------------------------ >8 ------------------------',
      '# Do not modify or remove the line above.',
      'Ignored-Key: value',
    ].join('\n');

    const trailers = parseCommitTrailers(msg);
    expect(trailers['adlc-checklist']).toEqual(['verified']);
    expect(trailers['ignored-key']).toBeUndefined();
  });

  it('parses per-file @ai-provenance markers and validates attributes', () => {
    const content = [
      '// @ai-provenance: assisted=yes tool=antigravity reviewed-by="Ahmed Maher"',
      'export const x = 1;',
      '// @ai-provenance: assisted=yes tool=todo',
    ].join('\n');

    const markers = scanFileProvenanceMarkers('src/example.ts', content);
    expect(markers).toHaveLength(2);
    expect(markers[0]?.valid).toBe(true);
    expect(markers[0]?.tool).toBe('antigravity');
    expect(markers[0]?.reviewedBy).toBe('Ahmed Maher');
    expect(markers[1]?.valid).toBe(false);
    expect(markers[1]?.errors.length).toBeGreaterThan(0);
  });

  it('appends and deduplicates entries in .ai-workflow/provenance.jsonl', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'provenance-log-'));
    tempDirs.push(dir);

    const entry = {
      recordedAt: '2026-12-02T14:00:00.000Z',
      commit: '1111111111111111111111111111111111111111',
      branch: 'feat/adlc-governance',
      author: 'Ahmed Maher <ahmed@example.com>',
      authorDate: '2026-12-02T14:00:00+02:00',
      subject: 'Test entry',
      aiAssisted: true,
      aiTool: 'antigravity',
      humanReviewedBy: 'Ahmed Maher',
      adlcChecklist: 'verified',
      filesChanged: ['src/app.ts'],
      fileMarkers: [],
    };

    const first = appendProvenanceEntry(entry, dir);
    const second = appendProvenanceEntry(entry, dir);

    expect(first.appended).toBe(true);
    expect(second.appended).toBe(false);
    expect(fs.existsSync(path.join(dir, PROVENANCE_LOG_REL_PATH))).toBe(true);

    const entries = readProvenanceLog(dir);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.commit).toBe(entry.commit);
  });

  it('installs commit-msg and post-commit hooks into a git repository with LF line endings', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-install-'));
    tempDirs.push(dir);

    execFileSync('git', ['init'], { cwd: dir, stdio: 'ignore' });
    fs.mkdirSync(path.join(dir, '.githooks'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.githooks', 'commit-msg'), '#!/usr/bin/env sh\r\necho ok\r\n');
    fs.writeFileSync(path.join(dir, '.githooks', 'post-commit'), '#!/usr/bin/env sh\r\necho ok\r\n');

    const res = installHooks(dir);
    expect(res.installed).toHaveLength(2);
    const commitMsgHook = fs.readFileSync(path.join(res.hooksDir, 'commit-msg'), 'utf8');
    const postCommitHook = fs.readFileSync(path.join(res.hooksDir, 'post-commit'), 'utf8');
    expect(commitMsgHook.includes('\r\n')).toBe(false);
    expect(postCommitHook.includes('\r\n')).toBe(false);
  });
});
