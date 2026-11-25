import type { ParsedEnvFile } from './dotenv.js';
import { type TypeSpec } from './types.js';
export interface InferredVariable {
    readonly name: string;
    readonly type: TypeSpec;
    readonly required: boolean;
    readonly secret: boolean;
}
/**
 * Guesses a schema from existing files. `.env.example` gives the order and the documented
 * variables; `.env` adds any it lacks and real values to infer types from. Values are only used
 * to infer types: none is ever written to the schema.
 */
export declare function inferVariables(files: readonly ParsedEnvFile[]): InferredVariable[];
export declare function inferType(name: string, value: string): TypeSpec;
/** Writes inferred variables as a `.env.schema` file, columns aligned. */
export declare function renderSchema(variables: readonly InferredVariable[], sources: readonly string[]): string;
