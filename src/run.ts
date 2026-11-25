import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { check, type EnvSource } from './check.js';
import { parseDotenv, type EnvEntry, type ParsedEnvFile } from './dotenv.js';
import { inferVariables, renderSchema } from './init.js';
import { createStyle, formatReport } from './report.js';
import { parseSchema, type Schema } from './schema.js';
import { VERSION } from './version.js';

export interface RunIo {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** Colour the output (the CLI decides from the terminal, NO_COLOR and FORCE_COLOR). */
  readonly color: boolean;
}

/** Exit codes: 0 all good, 1 the check found errors, 2 envguard could not run. */
export const EXIT = { ok: 0, problems: 1, usage: 2 } as const;

const HELP = `envguard ${VERSION}: check .env files against a schema

Usage
  envguard check [options]     check .env files against .env.schema (the default command)
  envguard init  [options]     write a .env.schema from your .env.example and .env

check options
  -e, --env <file>      a .env file to check; repeat to layer files, later ones win
                        (default: .env)
  -s, --schema <file>   the schema file (default: .env.schema)
  -p, --process         also check the process environment, which wins over files
                        (use this in CI, where variables are not in a file)
      --strict          variables missing from the schema are errors, not warnings
      --json            print the result as JSON

init options
  -f, --from <file>     a file to learn from; repeat for several
                        (default: .env.example and .env, those that exist)
  -s, --schema <file>   where to write the schema (default: .env.schema)
      --force           overwrite an existing schema

  -h, --help            show this help
  -v, --version         show the version
      --no-color        plain output

Docs: https://github.com/Valintes/envguard
`;

export function run(argv: readonly string[], io: RunIo): number {
  const args = [...argv];
  if (args.includes('-h') || args.includes('--help')) {
    io.stdout(HELP);
    return EXIT.ok;
  }
  if (args.includes('-v') || args.includes('--version')) {
    io.stdout(`${VERSION}\n`);
    return EXIT.ok;
  }

  const command = args[0] !== undefined && !args[0].startsWith('-') ? args.shift() : 'check';
  const color = io.color && !args.includes('--no-color');
  const flags = args.filter((arg) => arg !== '--no-color');

  try {
    if (command === 'check') return runCheck(flags, io, color);
    if (command === 'init') return runInit(flags, io, color);
    throw new UsageError(`unknown command "${command}"`);
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`envguard: ${error.message}\nRun "envguard --help" for usage.\n`);
      return EXIT.usage;
    }
    throw error;
  }
}

function runCheck(argv: string[], io: RunIo, color: boolean): number {
  const options = parseOptions(argv, {
    values: { '-e': 'env', '--env': 'env', '-s': 'schema', '--schema': 'schema' },
    switches: { '-p': 'process', '--process': 'process', '--strict': 'strict', '--json': 'json' },
  });

  const schemaPath = options.values.schema?.at(-1) ?? '.env.schema';
  const schemaFile = resolve(io.cwd, schemaPath);
  if (!existsSync(schemaFile)) {
    throw new UsageError(
      `no schema at ${schemaPath}. Create one with "envguard init", or pass --schema <file>.`,
    );
  }
  const schema = parseSchema(readFileSync(schemaFile, 'utf8'));

  const sources: EnvSource[] = [];
  const envPaths = options.values.env;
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

  if (options.switches.has('json')) {
    io.stdout(
      JSON.stringify(
        {
          ok: result.errors === 0,
          schema: schemaPath,
          sources: sources.map((source) => source.label),
          ...result,
        },
        null,
        2,
      ) + '\n',
    );
  } else {
    io.stdout(
      formatReport(
        result,
        schemaPath,
        sources.map((source) => source.label),
        createStyle(color),
      ),
    );
  }
  return result.errors === 0 ? EXIT.ok : EXIT.problems;
}

function runInit(argv: string[], io: RunIo, color: boolean): number {
  const options = parseOptions(argv, {
    values: { '-f': 'from', '--from': 'from', '-s': 'schema', '--schema': 'schema' },
    switches: { '--force': 'force' },
  });
  const style = createStyle(color);

  const schemaPath = options.values.schema?.at(-1) ?? '.env.schema';
  const schemaFile = resolve(io.cwd, schemaPath);
  if (existsSync(schemaFile) && !options.switches.has('force')) {
    throw new UsageError(`${schemaPath} already exists. Pass --force to overwrite it.`);
  }

  let fromPaths = options.values.from;
  if (fromPaths === undefined) {
    fromPaths = ['.env.example', '.env'].filter((path) => existsSync(resolve(io.cwd, path)));
    if (fromPaths.length === 0) {
      throw new UsageError('found neither .env.example nor .env here. Pass --from <file>.');
    }
  }
  const files: ParsedEnvFile[] = [];
  for (const path of fromPaths) {
    if (!existsSync(resolve(io.cwd, path))) throw new UsageError(`cannot find ${path}`);
    files.push(parseDotenv(readFileSync(resolve(io.cwd, path), 'utf8')));
  }

  const variables = inferVariables(files);
  writeFileSync(schemaFile, renderSchema(variables, fromPaths));

  const secrets = variables.filter((variable) => variable.secret).length;
  const optional = variables.filter((variable) => !variable.required).length;
  io.stdout(
    `${style.green('✔')} Wrote ${style.bold(relative(io.cwd, schemaFile) || schemaPath)} with ${variables.length} variables ` +
      style.dim(`(${secrets} secret, ${optional} optional)`) +
      `\n  Check the guessed types, then run ${style.bold('envguard check')}.\n`,
  );
  return EXIT.ok;
}

function fileSource(path: string, cwd: string): EnvSource {
  return {
    label: path,
    kind: 'file',
    parsed: parseDotenv(readFileSync(resolve(cwd, path), 'utf8')),
  };
}

/** The process environment, limited to the schema's variables (it holds many unrelated ones). */
function processSource(
  schema: Schema,
  env: Readonly<Record<string, string | undefined>>,
): EnvSource {
  const entries: EnvEntry[] = [];
  for (const name of schema.variables.keys()) {
    const value = env[name];
    if (value !== undefined) entries.push({ key: name, value, line: 0 });
  }
  return {
    label: 'process environment',
    kind: 'process',
    parsed: {
      entries,
      values: new Map(entries.map((entry) => [entry.key, entry])),
      problems: [],
    },
  };
}

class UsageError extends Error {}

interface OptionSpec {
  readonly values: Readonly<Record<string, string>>;
  readonly switches: Readonly<Record<string, string>>;
}

function parseOptions(argv: string[], spec: OptionSpec) {
  const values: Record<string, string[]> = {};
  const switches = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i] ?? '';
    const [flag = '', inline] = raw.startsWith('--') ? raw.split(/=(.*)/s, 2) : [raw, undefined];
    const valueName = spec.values[flag];
    const switchName = spec.switches[flag];
    if (valueName !== undefined) {
      const value = inline ?? argv[++i];
      if (value === undefined || (inline === undefined && value.startsWith('-'))) {
        throw new UsageError(`${flag} needs a file`);
      }
      (values[valueName] ??= []).push(value);
    } else if (switchName !== undefined && inline === undefined) {
      switches.add(switchName);
    } else {
      throw new UsageError(`unknown option "${raw}"`);
    }
  }
  return { values: values as Partial<Record<string, string[]>>, switches };
}
