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
import { checkValue, parseType } from './types.js';
const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
export function parseSchema(source) {
    const variables = new Map();
    const problems = [];
    const lines = source.replace(/^﻿/, '').split(/\r?\n/);
    lines.forEach((raw, index) => {
        const line = index + 1;
        const { code, comment } = splitComment(raw);
        const text = code.trim();
        if (text === '')
            return;
        const eq = text.indexOf('=');
        if (eq === -1) {
            problems.push({ line, message: `expected NAME = type, found "${text}"` });
            return;
        }
        const name = text.slice(0, eq).trim();
        if (!NAME.test(name)) {
            problems.push({ line, message: `"${name}" is not a valid variable name` });
            return;
        }
        if (variables.has(name)) {
            problems.push({
                line,
                message: `${name} is already declared on line ${variables.get(name)?.line}`,
            });
            return;
        }
        const tokens = tokenize(text.slice(eq + 1));
        const typeText = tokens.shift();
        if (typeText === undefined) {
            problems.push({ line, message: `${name} has no type` });
            return;
        }
        const type = parseType(typeText);
        if (typeof type === 'string') {
            problems.push({ line, message: `${name}: ${type}` });
            return;
        }
        let required;
        let secret = false;
        let defaultValue;
        for (const token of tokens) {
            if (token === 'required' || token === 'optional') {
                if (required !== undefined && required !== (token === 'required')) {
                    problems.push({ line, message: `${name} cannot be both required and optional` });
                    return;
                }
                required = token === 'required';
            }
            else if (token === 'secret') {
                secret = true;
            }
            else if (token.startsWith('default=')) {
                defaultValue = unquote(token.slice('default='.length));
            }
            else {
                problems.push({
                    line,
                    message: `${name}: unknown flag "${token}" (expected required, optional, secret or default=…)`,
                });
                return;
            }
        }
        if (defaultValue !== undefined) {
            const wrong = checkValue(defaultValue, type);
            if (wrong !== undefined) {
                problems.push({ line, message: `${name}: its default "${defaultValue}" ${wrong}` });
                return;
            }
        }
        variables.set(name, {
            name,
            type,
            required: required ?? defaultValue === undefined,
            secret,
            line,
            ...(defaultValue === undefined ? {} : { default: defaultValue }),
            ...(comment === undefined ? {} : { description: comment }),
        });
    });
    return { variables, problems };
}
/** Splits off a trailing `# comment` that is outside quotes and parentheses. */
function splitComment(raw) {
    let quote;
    let depth = 0;
    for (let i = 0; i < raw.length; i++) {
        const char = raw[i];
        if (quote !== undefined) {
            if (char === quote)
                quote = undefined;
        }
        else if (char === '"' || char === "'") {
            quote = char;
        }
        else if (char === '(') {
            depth++;
        }
        else if (char === ')') {
            depth = Math.max(0, depth - 1);
        }
        else if (char === '#' && depth === 0 && (i === 0 || /\s/.test(raw[i - 1] ?? ''))) {
            const comment = raw.slice(i + 1).trim();
            return comment === '' ? { code: raw.slice(0, i) } : { code: raw.slice(0, i), comment };
        }
    }
    return { code: raw };
}
/** Splits on whitespace, keeping quoted strings and parenthesised arguments whole. */
function tokenize(text) {
    const tokens = [];
    let current = '';
    let quote;
    let depth = 0;
    for (const char of text) {
        if (quote !== undefined) {
            current += char;
            if (char === quote)
                quote = undefined;
        }
        else if (char === '"' || char === "'") {
            quote = char;
            current += char;
        }
        else if (char === '(') {
            depth++;
            current += char;
        }
        else if (char === ')') {
            depth = Math.max(0, depth - 1);
            current += char;
        }
        else if (/\s/.test(char) && depth === 0) {
            if (current !== '')
                tokens.push(current);
            current = '';
        }
        else {
            current += char;
        }
    }
    if (current !== '')
        tokens.push(current);
    return tokens;
}
function unquote(value) {
    const first = value[0];
    if ((first === '"' || first === "'") && value.endsWith(first) && value.length >= 2) {
        return value.slice(1, -1);
    }
    return value;
}
