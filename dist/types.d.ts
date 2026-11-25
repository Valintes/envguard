/** The value types a schema can give a variable, and how each is checked. */
export type TypeSpec = {
    readonly kind: 'string';
    readonly min?: number;
    readonly max?: number;
} | {
    readonly kind: 'int';
    readonly min?: number;
    readonly max?: number;
} | {
    readonly kind: 'number';
    readonly min?: number;
    readonly max?: number;
} | {
    readonly kind: 'bool';
} | {
    readonly kind: 'port';
} | {
    readonly kind: 'url';
    readonly protocols: readonly string[];
} | {
    readonly kind: 'email';
} | {
    readonly kind: 'enum';
    readonly values: readonly string[];
} | {
    readonly kind: 'json';
};
export declare const TYPE_NAMES: readonly ["string", "int", "number", "bool", "port", "url", "email", "enum", "json"];
/**
 * Parses a type written in a schema: `int`, `int(min=1,max=10)`, `enum(a,b,c)`, `url(https)`.
 * Returns the spec, or a message saying what is wrong with it.
 */
export declare function parseType(text: string): TypeSpec | string;
/** Checks `value` against `type`; returns why it does not fit, or undefined when it does. */
export declare function checkValue(value: string, type: TypeSpec): string | undefined;
/** Writes a type back in schema syntax. */
export declare function formatType(type: TypeSpec): string;
