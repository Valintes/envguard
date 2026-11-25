import { checkValue, formatType } from './types.js';
/**
 * Checks the merged values of `sources` (later sources override earlier ones, as `.env.local`
 * overrides `.env`) against `schema`.
 */
export function check(schema, schemaLabel, sources, options = {}) {
    const issues = [];
    for (const problem of schema.problems) {
        issues.push({
            severity: 'error',
            code: 'schema-syntax',
            message: problem.message,
            location: { file: schemaLabel, line: problem.line },
        });
    }
    const merged = new Map();
    for (const source of sources) {
        for (const problem of source.parsed.problems) {
            issues.push({
                severity: 'error',
                code: 'env-syntax',
                message: problem.message,
                location: { file: source.label, line: problem.line },
            });
        }
        if (source.kind === 'file') {
            const seen = new Map();
            for (const entry of source.parsed.entries) {
                const first = seen.get(entry.key);
                if (first === undefined) {
                    seen.set(entry.key, entry.line);
                }
                else {
                    issues.push({
                        severity: 'warning',
                        code: 'duplicate',
                        variable: entry.key,
                        message: `set again here (first on line ${first}); this later value wins`,
                        location: { file: source.label, line: entry.line },
                    });
                }
            }
        }
        for (const entry of source.parsed.values.values()) {
            const location = source.kind === 'file' ? { file: source.label, line: entry.line } : { file: source.label };
            merged.set(entry.key, { value: entry.value, location });
            if (source.kind === 'file' && !schema.variables.has(entry.key)) {
                issues.push({
                    severity: options.strict === true ? 'error' : 'warning',
                    code: 'unknown',
                    variable: entry.key,
                    message: 'is not in the schema; add it to the schema or remove it',
                    location,
                });
            }
        }
    }
    const defaulted = [];
    for (const spec of schema.variables.values()) {
        const declared = { file: schemaLabel, line: spec.line };
        const found = merged.get(spec.name);
        if (found === undefined || found.value === '') {
            if (spec.default !== undefined) {
                defaulted.push(spec.name);
            }
            else if (spec.required) {
                issues.push(found === undefined
                    ? {
                        severity: 'error',
                        code: 'missing',
                        variable: spec.name,
                        message: `is required but not set (${describe(spec)})`,
                        declared,
                    }
                    : {
                        severity: 'error',
                        code: 'empty',
                        variable: spec.name,
                        message: `is required but empty (${describe(spec)})`,
                        location: found.location,
                        declared,
                    });
            }
            continue;
        }
        const wrong = checkValue(found.value, spec.type);
        if (wrong !== undefined) {
            issues.push({
                severity: 'error',
                code: 'invalid',
                variable: spec.name,
                message: wrong,
                location: found.location,
                declared,
                ...(spec.secret ? {} : { value: found.value }),
            });
        }
    }
    const errors = issues.filter((issue) => issue.severity === 'error').length;
    return {
        issues,
        errors,
        warnings: issues.length - errors,
        checked: schema.variables.size,
        defaulted,
    };
}
function describe(spec) {
    return spec.secret ? `${formatType(spec.type)}, secret` : formatType(spec.type);
}
