import type { ParsedEnvFile } from './dotenv.js';
import type { Schema, VariableSpec } from './schema.js';
import { checkValue, formatType } from './types.js';

export type Severity = 'error' | 'warning';

export type IssueCode =
  | 'schema-syntax'
  | 'env-syntax'
  | 'missing'
  | 'empty'
  | 'invalid'
  | 'unknown'
  | 'duplicate';

export interface Location {
  readonly file: string;
  readonly line?: number;
}

export interface Issue {
  readonly severity: Severity;
  readonly code: IssueCode;
  readonly variable?: string;
  readonly message: string;
  readonly location?: Location;
  /** Where the variable is declared in the schema (for problems about a variable). */
  readonly declared?: Location;
  /** The offending value, only for variables not marked `secret`. */
  readonly value?: string;
}

/** One place values come from: a .env file, or the process environment. */
export interface EnvSource {
  /** A file path, or a label such as "process environment". */
  readonly label: string;
  readonly kind: 'file' | 'process';
  readonly parsed: ParsedEnvFile;
}

export interface CheckOptions {
  /** Treat variables that are not in the schema as errors instead of warnings. */
  readonly strict?: boolean;
}

export interface CheckResult {
  readonly issues: readonly Issue[];
  readonly errors: number;
  readonly warnings: number;
  /** Number of variables declared in the schema. */
  readonly checked: number;
  /** Variables that are unset and fall back to their schema default. */
  readonly defaulted: readonly string[];
}

/**
 * Checks the merged values of `sources` (later sources override earlier ones, as `.env.local`
 * overrides `.env`) against `schema`.
 */
export function check(
  schema: Schema,
  schemaLabel: string,
  sources: readonly EnvSource[],
  options: CheckOptions = {},
): CheckResult {
  const issues: Issue[] = [];

  for (const problem of schema.problems) {
    issues.push({
      severity: 'error',
      code: 'schema-syntax',
      message: problem.message,
      location: { file: schemaLabel, line: problem.line },
    });
  }

  const merged = new Map<string, { value: string; location: Location }>();
  for (const source of sources) {
    for (const problem of source.parsed.problems) {
      issues.push({
        severity: 'error',
        code: 'env-syntax',
        message: problem.message,
        location: { file: source.label, line: problem.line },
      });
    }

    if (source.kind === 'file') {
      const seen = new Map<string, number>();
      for (const entry of source.parsed.entries) {
        const first = seen.get(entry.key);
        if (first === undefined) {
          seen.set(entry.key, entry.line);
        } else {
          issues.push({
            severity: 'warning',
            code: 'duplicate',
            variable: entry.key,
            message: `set again here (first on line ${first}); this later value wins`,
            location: { file: source.label, line: entry.line },
          });
        }
      }
    }

    for (const entry of source.parsed.values.values()) {
      const location: Location =
        source.kind === 'file' ? { file: source.label, line: entry.line } : { file: source.label };
      merged.set(entry.key, { value: entry.value, location });

      if (source.kind === 'file' && !schema.variables.has(entry.key)) {
        issues.push({
          severity: options.strict === true ? 'error' : 'warning',
          code: 'unknown',
          variable: entry.key,
          message: 'is not in the schema; add it to the schema or remove it',
          location,
        });
      }
    }
  }

  const defaulted: string[] = [];
  for (const spec of schema.variables.values()) {
    const declared: Location = { file: schemaLabel, line: spec.line };
    const found = merged.get(spec.name);
    if (found === undefined || found.value === '') {
      if (spec.default !== undefined) {
        defaulted.push(spec.name);
      } else if (spec.required) {
        issues.push(
          found === undefined
            ? {
                severity: 'error',
                code: 'missing',
                variable: spec.name,
                message: `is required but not set (${describe(spec)})`,
                declared,
              }
            : {
                severity: 'error',
                code: 'empty',
                variable: spec.name,
                message: `is required but empty (${describe(spec)})`,
                location: found.location,
                declared,
              },
        );
      }
      continue;
    }

    const wrong = checkValue(found.value, spec.type);
    if (wrong !== undefined) {
      issues.push({
        severity: 'error',
        code: 'invalid',
        variable: spec.name,
        message: wrong,
        location: found.location,
        declared,
        ...(spec.secret ? {} : { value: found.value }),
      });
    }
  }

  const errors = issues.filter((issue) => issue.severity === 'error').length;
  return {
    issues,
    errors,
    warnings: issues.length - errors,
    checked: schema.variables.size,
    defaulted,
  };
}

function describe(spec: VariableSpec): string {
  return spec.secret ? `${formatType(spec.type)}, secret` : formatType(spec.type);
}
