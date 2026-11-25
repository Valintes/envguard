/**
 * `.env.example` written from the schema, so the two never drift apart. The schema is the source
 * of truth: every variable appears once, in schema order, with its type and description as a
 * comment. Secret variables are always left empty; others keep a valid example value already in
 * the file, or else take their default.
 */
import type { ParsedEnvFile } from './dotenv.js';
import type { Schema } from './schema.js';
export declare function renderExample(schema: Schema, schemaLabel: string, existing?: ParsedEnvFile): string;
export interface ExampleDrift {
    /** In the schema, absent from the example file. */
    readonly missing: readonly string[];
    /** In the example file, absent from the schema. */
    readonly extra: readonly string[];
    /** True when the file differs from what `sync` would write (including only in layout). */
    readonly outOfDate: boolean;
}
export declare function exampleDrift(expected: string, schema: Schema, existing?: ParsedEnvFile, text?: string): ExampleDrift;
