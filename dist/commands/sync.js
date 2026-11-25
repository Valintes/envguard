import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseDotenv } from '../dotenv.js';
import { annotation, repoPath } from '../github.js';
import { EXIT } from '../io.js';
import { FORMAT_OPTIONS, parseOptions, readFormat, UsageError } from '../options.js';
import { createStyle } from '../report.js';
import { exampleDrift, renderExample } from '../sync.js';
import { readSchema } from './check.js';
export function runSync(argv, io, color) {
    const options = parseOptions(argv, {
        values: { '-s': 'schema', '--schema': 'schema', '-o': 'example', '--example': 'example', ...FORMAT_OPTIONS.values },
        switches: { '--check': 'check', ...FORMAT_OPTIONS.switches },
    });
    const format = readFormat(options);
    const style = createStyle(color && format === 'pretty');
    const schemaPath = options.values['schema']?.at(-1) ?? '.env.schema';
    const examplePath = options.values['example']?.at(-1) ?? '.env.example';
    const schema = readSchema(schemaPath, io.cwd);
    if (schema.problems.length > 0) {
        const first = schema.problems[0];
        throw new UsageError(`${schemaPath}:${first?.line} ${first?.message}. Fix the schema (envguard check lists every problem) before syncing.`);
    }
    const exampleFile = resolve(io.cwd, examplePath);
    const text = existsSync(exampleFile) ? readFileSync(exampleFile, 'utf8') : undefined;
    const existing = text === undefined ? undefined : parseDotenv(text);
    const expected = renderExample(schema, schemaPath, existing);
    const drift = exampleDrift(expected, schema, existing, text);
    if (options.switches.has('check')) {
        if (format === 'json') {
            io.stdout(JSON.stringify({ ok: !drift.outOfDate, example: examplePath, ...drift }, null, 2) + '\n');
            return drift.outOfDate ? EXIT.problems : EXIT.ok;
        }
        if (!drift.outOfDate) {
            io.stdout(`${style.green('✔')} ${examplePath} matches ${schemaPath}\n`);
            return EXIT.ok;
        }
        const details = [
            text === undefined ? 'does not exist' : undefined,
            drift.missing.length > 0 && text !== undefined ? `lacks ${drift.missing.join(', ')}` : undefined,
            drift.extra.length > 0 ? `has ${drift.extra.join(', ')}, not in the schema` : undefined,
        ].filter((part) => part !== undefined);
        const summary = `${examplePath} is out of date with ${schemaPath}${details.length > 0 ? `: it ${details.join('; ')}` : ''}. Run envguard sync.`;
        if (format === 'github') {
            const file = repoPath(text === undefined ? schemaPath : examplePath, io.cwd, io.env);
            io.stdout(annotation('error', summary, { file }) + '\n');
        }
        io.stdout(`${style.red('✖')} ${summary}\n`);
        return EXIT.problems;
    }
    if (!drift.outOfDate) {
        io.stdout(`${style.green('✔')} ${examplePath} already matches ${schemaPath}\n`);
        return EXIT.ok;
    }
    writeFileSync(exampleFile, expected);
    const changes = [
        drift.missing.length > 0 && text !== undefined ? `added ${drift.missing.join(', ')}` : undefined,
        drift.extra.length > 0 ? `removed ${drift.extra.join(', ')}` : undefined,
    ].filter((part) => part !== undefined);
    io.stdout(`${style.green('✔')} ${text === undefined ? 'Wrote' : 'Updated'} ${style.bold(examplePath)} from ${schemaPath}` +
        (changes.length > 0 ? style.dim(` (${changes.join('; ')})`) : '') +
        '\n');
    return EXIT.ok;
}
