/**
 * `.env.example` written from the schema, so the two never drift apart. The schema is the source
 * of truth: every variable appears once, in schema order, with its type and description as a
 * comment. Secret variables are always left empty; others keep a valid example value already in
 * the file, or else take their default.
 */
import { checkValue, formatType } from './types.js';
export function renderExample(schema, schemaLabel, existing) {
    const lines = [
        `# Generated from ${schemaLabel} by envguard sync: edit the schema, then run envguard sync.`,
        '# Copy this file to .env and fill in the values.',
    ];
    for (const spec of schema.variables.values()) {
        lines.push('', `# ${hint(spec)}`, `${spec.name}=${quote(exampleValue(spec, existing))}`);
    }
    return lines.join('\n') + '\n';
}
export function exampleDrift(expected, schema, existing, text) {
    const keys = new Set(existing?.values.keys() ?? []);
    return {
        missing: [...schema.variables.keys()].filter((name) => !keys.has(name)),
        extra: [...keys].filter((name) => !schema.variables.has(name)),
        outOfDate: text === undefined || normalize(text) !== normalize(expected),
    };
}
function exampleValue(spec, existing) {
    if (spec.secret)
        return '';
    const current = existing?.values.get(spec.name)?.value;
    if (current !== undefined && current !== '' && checkValue(current, spec.type) === undefined) {
        return current;
    }
    return spec.default ?? '';
}
function hint(spec) {
    const traits = [
        formatType(spec.type),
        spec.required ? 'required' : spec.default === undefined ? 'optional' : `default ${spec.default}`,
        ...(spec.secret ? ['secret'] : []),
    ].join(', ');
    return spec.description === undefined ? traits : `${spec.description} (${traits})`;
}
function quote(value) {
    if (value === '' || /^[^\s#"'\\]+$/.test(value))
        return value;
    return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}
function normalize(text) {
    return text.replace(/\r\n/g, '\n').trimEnd();
}
