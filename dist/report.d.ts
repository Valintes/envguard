import type { CheckResult } from './check.js';
export interface Style {
    readonly red: (text: string) => string;
    readonly yellow: (text: string) => string;
    readonly green: (text: string) => string;
    readonly dim: (text: string) => string;
    readonly bold: (text: string) => string;
}
export declare function createStyle(color: boolean): Style;
/** The human-readable report `envguard check` prints. */
export declare function formatReport(result: CheckResult, schemaLabel: string, sourceLabels: readonly string[], style: Style): string;
