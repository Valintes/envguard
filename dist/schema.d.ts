/**
 * The `.env.schema` format: one variable per line.
 *
 *     # comments and blank lines are ignored
 *     DATABASE_URL   = url(postgres,postgresql)  secret      # where the app's data lives
 *     PORT           = port                      default=3000
 *     NODE_ENV       = enum(development,production,test)
 *     SENTRY_DSN     = url                       optional secret
 *
 * A variable is required unless it is marked `optional` or has a `default=`.
 * `secret` keeps its value out of every report.
 */
import { type TypeSpec } from './types.js';
export interface VariableSpec {
    readonly name: string;
    readonly type: TypeSpec;
    readonly required: boolean;
    readonly secret: boolean;
    readonly default?: string;
    readonly description?: string;
    readonly line: number;
}
export interface SchemaProblem {
    readonly line: number;
    readonly message: string;
}
export interface Schema {
    readonly variables: ReadonlyMap<string, VariableSpec>;
    readonly problems: readonly SchemaProblem[];
}
export declare function parseSchema(source: string): Schema;
