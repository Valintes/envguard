/** A problem with how envguard was called: printed with a hint, exit code 2. */
export declare class UsageError extends Error {
}
export interface OptionSpec {
    /** Options that take a value, e.g. `{ '-e': 'env', '--env': 'env' }`. */
    readonly values: Readonly<Record<string, string>>;
    /** Options that are on or off, e.g. `{ '--strict': 'strict' }`. */
    readonly switches: Readonly<Record<string, string>>;
    /** Whether bare arguments (such as file names) are accepted. */
    readonly positionals?: boolean;
}
export interface ParsedOptions {
    readonly values: Partial<Record<string, string[]>>;
    readonly switches: ReadonlySet<string>;
    readonly positionals: readonly string[];
}
export declare function parseOptions(argv: readonly string[], spec: OptionSpec): ParsedOptions;
export type Format = 'pretty' | 'json' | 'github';
/** `--format pretty|json|github`, with `--json` kept as a shorthand. */
export declare function readFormat(options: ParsedOptions): Format;
export declare const FORMAT_OPTIONS: {
    readonly values: {
        readonly '--format': "format";
    };
    readonly switches: {
        readonly '--json': "json";
    };
};
