import { describe, expect, it } from 'vitest';
import { checkToolAllowed } from '../../scripts/workflow/tool-guard.js';

describe('tool-guard', () => {
  it('allows configured built-in and read-only MCP tools', () => {
    expect(checkToolAllowed('Read', 'planner').allowed).toBe(true);
    expect(checkToolAllowed('mcp__github__get_issue', 'planner').allowed).toBe(true);
    expect(checkToolAllowed('Edit', 'developer').allowed).toBe(true);
  });

  it('rejects an invented/hallucinated tool and lists available tools', () => {
    const result = checkToolAllowed('github_delete_repo');
    expect(result.allowed).toBe(false);
    expect(result.availableTools).toContain('Read');
    expect(result.availableTools).toContain('mcp__github__get_issue');
    expect(result.reason).toContain('github_delete_repo');
  });

  it('enforces per-agent restrictions (reviewer cannot Edit or Write)', () => {
    expect(checkToolAllowed('Edit', 'reviewer').allowed).toBe(false);
    expect(checkToolAllowed('Write', 'reviewer').allowed).toBe(false);
    expect(checkToolAllowed('Read', 'reviewer').allowed).toBe(true);
  });
});
