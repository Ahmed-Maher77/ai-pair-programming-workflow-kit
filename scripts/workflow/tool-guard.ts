import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface ToolInventory {
  agentTools: Record<string, string[]>;
  mcpServers: string[];
  allAllowedTools: string[];
}

export interface ToolCheckResult {
  allowed: boolean;
  requestedTool: string;
  availableTools: string[];
  reason: string;
}

function parseFrontmatterTools(markdown: string): { name: string; tools: string[] } | null {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match?.[1]) {
    return null;
  }

  const lines = match[1].split(/\r?\n/);
  let name = '';
  const tools: string[] = [];
  let inTools = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('name:')) {
      name = trimmed.slice('name:'.length).trim();
      inTools = false;
      continue;
    }
    if (trimmed.startsWith('tools:')) {
      const inline = trimmed.slice('tools:'.length).trim();
      if (inline.length > 0) {
        for (const item of inline.split(',')) {
          const clean = item.trim();
          if (clean) tools.push(clean);
        }
        inTools = false;
      } else {
        inTools = true;
      }
      continue;
    }
    if (inTools && trimmed.startsWith('- ')) {
      const tool = trimmed.slice(2).trim();
      if (tool) tools.push(tool);
    } else if (trimmed.length > 0 && !trimmed.startsWith('#')) {
      inTools = false;
    }
  }

  return name ? { name, tools } : null;
}

/**
 * Loads tool allowlists from `.claude/agents/*.md` and MCP server names from `.mcp.json`.
 */
export function loadToolInventory(rootDir = process.cwd()): ToolInventory {
  const agentsDir = path.resolve(rootDir, '.claude/agents');
  const agentTools: Record<string, string[]> = {};
  const allToolsSet = new Set<string>();

  if (fs.existsSync(agentsDir)) {
    for (const entry of fs.readdirSync(agentsDir)) {
      if (!entry.endsWith('.md')) continue;
      const content = fs.readFileSync(path.join(agentsDir, entry), 'utf8');
      const parsed = parseFrontmatterTools(content);
      if (parsed) {
        agentTools[parsed.name] = parsed.tools;
        for (const tool of parsed.tools) {
          allToolsSet.add(tool);
        }
      }
    }
  }

  const mcpPath = path.resolve(rootDir, '.mcp.json');
  const mcpServers: string[] = [];
  if (fs.existsSync(mcpPath)) {
    const mcpConfig = JSON.parse(fs.readFileSync(mcpPath, 'utf8')) as {
      mcpServers?: Record<string, unknown>;
    };
    if (mcpConfig.mcpServers && typeof mcpConfig.mcpServers === 'object') {
      mcpServers.push(...Object.keys(mcpConfig.mcpServers));
    }
  }

  return {
    agentTools,
    mcpServers,
    allAllowedTools: Array.from(allToolsSet).sort(),
  };
}

/**
 * Checks whether a requested tool name is permitted (optionally scoped to a specific agent).
 */
export function checkToolAllowed(
  requestedTool: string,
  agentName?: string,
  rootDir = process.cwd(),
): ToolCheckResult {
  const inventory = loadToolInventory(rootDir);

  if (agentName) {
    const scopedTools = inventory.agentTools[agentName];
    if (!scopedTools) {
      return {
        allowed: false,
        requestedTool,
        availableTools: inventory.allAllowedTools,
        reason: `Unknown agent "${agentName}". Available agents: ${Object.keys(inventory.agentTools).join(', ')}`,
      };
    }

    const allowed = scopedTools.includes(requestedTool);
    return {
      allowed,
      requestedTool,
      availableTools: scopedTools,
      reason: allowed
        ? `Tool "${requestedTool}" is allowed for agent "${agentName}".`
        : `Tool "${requestedTool}" is not in the allowlist for agent "${agentName}".`,
    };
  }

  const allowed = inventory.allAllowedTools.includes(requestedTool);
  return {
    allowed,
    requestedTool,
    availableTools: inventory.allAllowedTools,
    reason: allowed
      ? `Tool "${requestedTool}" is in the configured agent/MCP allowlist.`
      : `Unknown or disallowed tool "${requestedTool}" (rejected against .claude/agents/*.md + .mcp.json).`,
  };
}

function main(): void {
  const [, , requestedTool, agentName] = process.argv;
  if (!requestedTool) {
    console.error('Usage: tsx scripts/workflow/tool-guard.ts <toolName> [agentName]');
    process.exit(1);
  }

  const result = checkToolAllowed(requestedTool, agentName);
  if (!result.allowed) {
    console.error(`[TOOL REJECTED] ${result.reason}`);
    console.error(`Available tools: ${result.availableTools.join(', ')}`);
    process.exit(1);
  }

  console.log(`[TOOL ALLOWED] ${result.reason}`);
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
