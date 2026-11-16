import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import type { ErrorObject } from 'ajv';

export type HandoffKind = 'plan' | 'report' | 'review';

const SCHEMA_FILES: Record<HandoffKind, string> = {
  plan: '.ai-workflow/schemas/implementation-plan.schema.json',
  report: '.ai-workflow/schemas/implementation-report.schema.json',
  review: '.ai-workflow/schemas/review-report.schema.json',
};

export interface HandoffValidationResult {
  valid: boolean;
  kind: HandoffKind;
  errors: string[];
  data?: Record<string, unknown>;
}

function formatAjvErrors(errors: ErrorObject[] | null | undefined): string[] {
  if (!errors || errors.length === 0) {
    return ['Unknown schema validation error'];
  }
  return errors.map((err) => {
    const location = err.instancePath ? err.instancePath : '(root)';
    if (err.keyword === 'required' && typeof err.params?.missingProperty === 'string') {
      return `Missing required field "${err.params.missingProperty}" at ${location}`;
    }
    if (
      err.keyword === 'additionalProperties' &&
      typeof err.params?.additionalProperty === 'string'
    ) {
      return `Unexpected field "${err.params.additionalProperty}" at ${location}`;
    }
    return `${location}: ${err.message ?? 'invalid value'}`;
  });
}

/**
 * Validates an in-memory handoff payload against its JSON Schema (draft 2020-12).
 */
export function validateHandoffData(
  kind: HandoffKind,
  data: unknown,
  rootDir = process.cwd(),
): HandoffValidationResult {
  const schemaPath = path.resolve(rootDir, SCHEMA_FILES[kind]);
  const schemaRaw = fs.readFileSync(schemaPath, 'utf8');
  const schema = JSON.parse(schemaRaw) as Record<string, unknown>;

  const AjvConstructor = Ajv2020.default ?? Ajv2020;
  const ajv = new AjvConstructor({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  const valid = Boolean(validate(data));

  if (!valid) {
    return {
      valid: false,
      kind,
      errors: formatAjvErrors(validate.errors),
    };
  }

  return {
    valid: true,
    kind,
    errors: [],
    data: data as Record<string, unknown>,
  };
}

/**
 * Reads and validates a handoff JSON file from disk.
 */
export function validateHandoffFile(
  kind: HandoffKind,
  filePath: string,
  rootDir = process.cwd(),
): HandoffValidationResult {
  const resolved = path.resolve(rootDir, filePath);
  if (!fs.existsSync(resolved)) {
    return {
      valid: false,
      kind,
      errors: [`File not found: ${filePath}`],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      kind,
      errors: [`Malformed JSON in ${filePath}: ${message}`],
    };
  }

  return validateHandoffData(kind, parsed, rootDir);
}

function main(): void {
  const [, , rawKind, filePath] = process.argv;
  if (
    (rawKind !== 'plan' && rawKind !== 'report' && rawKind !== 'review') ||
    !filePath
  ) {
    console.error('Usage: tsx scripts/workflow/validate-handoff.ts <plan|report|review> <file>');
    process.exit(1);
  }

  const result = validateHandoffFile(rawKind, filePath);
  if (!result.valid) {
    console.error(`[HANDOFF INVALID] (${rawKind}) ${filePath}`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`[HANDOFF VALID] (${rawKind}) ${filePath}`);
}

const entryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === entryUrl) {
  main();
}
