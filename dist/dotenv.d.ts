/**
 * A .env file parser that keeps line numbers, so every problem can point at the line to fix.
 *
 * Supports the syntax most loaders accept: `KEY=value`, an optional `export ` prefix, blank lines,
 * `#` comments, inline `#` comments after unquoted values, single-quoted values (literal),
 * double-quoted values (with \n, \r, \t, \", \\ escapes) and double-quoted values spanning lines.
 */
export interface EnvEntry {
    readonly key: string;
    readonly value: string;
    readonly line: number;
}
export interface EnvParseProblem {
    readonly line: number;
    readonly message: string;
}
export interface ParsedEnvFile {
    /** Every assignment in file order, duplicates included. */
    readonly entries: readonly EnvEntry[];
    /** The value each key ends up with (the last assignment wins, as in most loaders). */
    readonly values: ReadonlyMap<string, EnvEntry>;
    readonly problems: readonly EnvParseProblem[];
}
export declare function parseDotenv(source: string): ParsedEnvFile;
