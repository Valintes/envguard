/** The value types a schema can give a variable, and how each is checked. */
export const TYPE_NAMES = [
    'string',
    'int',
    'number',
    'bool',
    'port',
    'url',
    'email',
    'enum',
    'json',
];
const BOOLEANS = new Set(['true', 'false', '1', '0', 'yes', 'no', 'on', 'off']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INTEGER = /^[+-]?\d+$/;
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
/**
 * Parses a type written in a schema: `int`, `int(min=1,max=10)`, `enum(a,b,c)`, `url(https)`.
 * Returns the spec, or a message saying what is wrong with it.
 */
export function parseType(text) {
    const match = /^([a-z]+)(?:\((.*)\))?$/.exec(text.trim());
    if (match === null)
        return `"${text}" is not a type`;
    const name = match[1] ?? '';
    const args = match[2] === undefined ? [] : splitArgs(match[2]);
    switch (name) {
        case 'string':
        case 'int':
        case 'number': {
            const bounds = {};
            for (const arg of args) {
                const [key, raw] = arg.split('=').map((part) => part.trim());
                if ((key !== 'min' && key !== 'max') || raw === undefined || !NUMBER.test(raw)) {
                    return `${name}(…) takes min=<number> and max=<number>, not "${arg}"`;
                }
                bounds[key] = Number(raw);
            }
            if (bounds.min !== undefined && bounds.max !== undefined && bounds.min > bounds.max) {
                return `${name}(…) has min greater than max`;
            }
            return { kind: name, ...bounds };
        }
        case 'bool':
        case 'port':
        case 'email':
        case 'json':
            if (args.length > 0)
                return `${name} takes no arguments`;
            return { kind: name };
        case 'url':
            return { kind: 'url', protocols: args.map((arg) => arg.replace(/:$/, '').toLowerCase()) };
        case 'enum':
            if (args.length === 0)
                return 'enum(…) needs at least one value, like enum(dev,prod)';
            return { kind: 'enum', values: args };
        default:
            return `unknown type "${name}" (expected one of: ${TYPE_NAMES.join(', ')})`;
    }
}
/** Checks `value` against `type`; returns why it does not fit, or undefined when it does. */
export function checkValue(value, type) {
    switch (type.kind) {
        case 'string':
            if (type.min !== undefined && value.length < type.min) {
                return `must be at least ${type.min} characters (has ${value.length})`;
            }
            if (type.max !== undefined && value.length > type.max) {
                return `must be at most ${type.max} characters (has ${value.length})`;
            }
            return undefined;
        case 'int':
        case 'number': {
            const fits = type.kind === 'int' ? INTEGER.test(value) : NUMBER.test(value);
            if (!fits)
                return type.kind === 'int' ? 'must be a whole number' : 'must be a number';
            const n = Number(value);
            if (type.min !== undefined && n < type.min)
                return `must be ${type.min} or more`;
            if (type.max !== undefined && n > type.max)
                return `must be ${type.max} or less`;
            return undefined;
        }
        case 'bool':
            return BOOLEANS.has(value.toLowerCase())
                ? undefined
                : 'must be true/false (also accepted: 1/0, yes/no, on/off)';
        case 'port': {
            if (!INTEGER.test(value))
                return 'must be a port number (1-65535)';
            const n = Number(value);
            return n >= 1 && n <= 65535 ? undefined : 'must be a port number (1-65535)';
        }
        case 'url': {
            // `new URL` alone accepts "localhost:5432/db" (scheme "localhost:"), a classic mistake.
            if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
                return 'must be a full URL, like https://example.com';
            }
            let url;
            try {
                url = new URL(value);
            }
            catch {
                return 'must be a full URL, like https://example.com';
            }
            const protocol = url.protocol.replace(/:$/, '');
            if (type.protocols.length > 0 && !type.protocols.includes(protocol)) {
                return `must be a ${type.protocols.join(' or ')} URL (found ${protocol})`;
            }
            return undefined;
        }
        case 'email':
            return EMAIL.test(value) ? undefined : 'must be an email address';
        case 'enum':
            return type.values.includes(value) ? undefined : `must be one of: ${type.values.join(', ')}`;
        case 'json':
            try {
                JSON.parse(value);
                return undefined;
            }
            catch {
                return 'must be valid JSON';
            }
    }
}
/** Writes a type back in schema syntax. */
export function formatType(type) {
    switch (type.kind) {
        case 'string':
        case 'int':
        case 'number': {
            const args = [
                type.min === undefined ? undefined : `min=${type.min}`,
                type.max === undefined ? undefined : `max=${type.max}`,
            ].filter((arg) => arg !== undefined);
            return args.length === 0 ? type.kind : `${type.kind}(${args.join(',')})`;
        }
        case 'url':
            return type.protocols.length === 0 ? 'url' : `url(${type.protocols.join(',')})`;
        case 'enum':
            return `enum(${type.values.join(',')})`;
        default:
            return type.kind;
    }
}
function splitArgs(text) {
    return text
        .split(',')
        .map((arg) => arg.trim())
        .filter((arg) => arg !== '');
}
