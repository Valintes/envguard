import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { check, type EnvSource, type Issue } from '../check.js';
import { parseDotenv, type EnvEntry } from '../dotenv.js';
import { annotation, repoPath } from '../github.js';
import { EXIT, type RunIo } from '../io.js';
import { FORMAT_OPTIONS, parseOptions, readFormat, UsageError } from '../options.js';
import { createStyle, formatReport } from '../report.js';
import { parseSchema, type Schema } from '../schema.js';

export function runCheck(argv: readonly string[], io: RunIo, color: boolean): number {
  const options = parseOptions(argv, {
    values: { '-e': 'env', '--env': 'env', '-s': 'schema', '--schema': 'schema', ...FORMAT_OPTIONS.values },
    switches: { '-p': 'process', '--process': 'process', '--strict': 'strict', ...FORMAT_OPTIONS.switches },
  });
  const format = readFormat(options);

  const schemaPath = options.values['schema']?.at(-1) ?? '.env.schema';
  const schema = readSchema(schemaPath, io.cwd);

  const sources: EnvSource[] = [];
  const envPaths = options.values['env'];
  if (envPaths === undefined) {
    if (existsSync(resolve(io.cwd, '.env'))) {
      sources.push(fileSource('.env', io.cwd));
    } else if (!options.switches.has('process')) {
      throw new UsageError('no .env file here. Pass --env <file>, or --process to check the environment.');
    }
  } else {
    for (const path of envPaths) {
      if (!existsSync(resolve(io.cwd, path))) throw new UsageError(`cannot find ${path}`);
      sources.push(fileSource(path, io.cwd));
    }
  }
  if (options.switches.has('process')) sources.push(processSource(schema, io.env));

  const result = check(schema, schemaPath, sources, { strict: options.switches.has('strict') });
  const labels = sources.map((source) => source.label);

  if (format === 'json') {
    io.stdout(
      JSON.stringify({ ok: result.errors === 0, schema: schemaPath, sources: labels, ...result }, null, 2) +
        '\n',
    );
  } else {
    if (format === 'github') {
      for (const issue of result.issues) io.stdout(issueAnnotation(issue, io) + '\n');
    }
    io.stdout(formatReport(result, schemaPath, labels, createStyle(color && format === 'pretty')));
  }
  return result.errors === 0 ? EXIT.ok : EXIT.problems;
}

export function readSchema(schemaPath: string, cwd: string): Schema {
  const schemaFile = resolve(cwd, schemaPath);
  if (!existsSync(schemaFile)) {
    throw new UsageError(
      `no schema at ${schemaPath}. Create one with "envguard init", or pass --schema <file>.`,
    );
  }
  return parseSchema(readFileSync(schemaFile, 'utf8'));
}

function issueAnnotation(issue: Issue, io: RunIo): string {
  // A file and line where possible: the .env line, or else the schema line that declares it.
  const inFile = issue.location?.line === undefined ? undefined : issue.location;
  const location = inFile ?? issue.declared ?? issue.location;
  const value = issue.value === undefined ? '' : ` (found ${JSON.stringify(issue.value)})`;
  const subject = issue.variable === undefined ? '' : `${issue.variable} `;
  const where =
    inFile === undefined && issue.location !== undefined ? ` in the ${issue.location.file}` : '';
  return annotation(
    issue.severity,
    `${subject}${issue.message}${value}${where}`,
    location === undefined || location.file === 'process environment'
      ? undefined
      : { ...location, file: repoPath(location.file, io.cwd, io.env) },
  );
}

function fileSource(path: string, cwd: string): EnvSource {
  return { label: path, kind: 'file', parsed: parseDotenv(readFileSync(resolve(cwd, path), 'utf8')) };
}

/** The process environment, limited to the schema's variables (it holds many unrelated ones). */
function processSource(schema: Schema, env: Readonly<Record<string, string | undefined>>): EnvSource {
  const entries: EnvEntry[] = [];
  for (const name of schema.variables.keys()) {
    const value = env[name];
    if (value !== undefined) entries.push({ key: name, value, line: 0 });
  }
  return {
    label: 'process environment',
    kind: 'process',
    parsed: { entries, values: new Map(entries.map((entry) => [entry.key, entry])), problems: [] },
  };
}
