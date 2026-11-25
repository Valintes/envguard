import type { ParsedEnvFile } from './dotenv.js';
import type { Schema } from './schema.js';
export type Severity = 'error' | 'warning';
export type IssueCode = 'schema-syntax' | 'env-syntax' | 'missing' | 'empty' | 'invalid' | 'unknown' | 'duplicate';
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
export declare function check(schema: Schema, schemaLabel: string, sources: readonly EnvSource[], options?: CheckOptions): CheckResult;
