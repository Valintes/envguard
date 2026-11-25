/**
 * Finds secrets that should not be where they are: real-looking keys in example files, and real
 * environment files committed to Git. Matches are only ever shown shortened (`sk_l…, 32 chars`).
 */
export type FindingSeverity = 'error' | 'warning';
export interface Finding {
    readonly severity: FindingSeverity;
    readonly rule: string;
    readonly file: string;
    readonly line?: number;
    readonly variable?: string;
    readonly message: string;
    /** A shortened form of what was found, never the whole secret. */
    readonly preview?: string;
}
/** A value that is clearly a stand-in, not a credential. */
export declare function isPlaceholder(value: string): boolean;
/** Shannon entropy in bits per character: random keys score high, words and settings low. */
export declare function entropy(value: string): number;
export declare function preview(secret: string): string;
/** Scans the contents of one env-format file. */
export declare function scanEnvText(file: string, text: string): Finding[];
/** Env-format files worth scanning: `.env`, `.env.example`, `config/app.env` and the like. */
export declare function isEnvFile(path: string): boolean;
/** Example files are meant to be committed; `.env`, `.env.local`, `.env.production` are not. */
export declare function isRealEnvFile(path: string): boolean;
