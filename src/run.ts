import { runCheck } from './commands/check.js';
import { runInit } from './commands/init.js';
import { runScan } from './commands/scan.js';
import { runSync } from './commands/sync.js';
import { EXIT, type RunIo } from './io.js';
import { UsageError } from './options.js';
import { VERSION } from './version.js';

export { EXIT, type RunIo } from './io.js';

const HELP = `envguard ${VERSION}: check .env files against a schema

Usage
  envguard check [options]     check .env files against .env.schema (the default command)
  envguard init  [options]     write a .env.schema from your .env.example and .env
  envguard sync  [options]     write .env.example from the schema
  envguard scan  [files...]    find real secrets in example files and committed .env files

check options
  -e, --env <file>      a .env file to check; repeat to layer files, later ones win
                        (default: .env)
  -s, --schema <file>   the schema file (default: .env.schema)
  -p, --process         also check the process environment, which wins over files
                        (use this in CI, where variables are not in a file)
      --strict          variables missing from the schema are errors, not warnings

init options
  -f, --from <file>     a file to learn from; repeat for several
                        (default: .env.example and .env, those that exist)
  -s, --schema <file>   where to write the schema (default: .env.schema)
      --force           overwrite an existing schema

sync options
  -o, --example <file>  the example file to write (default: .env.example)
  -s, --schema <file>   the schema file (default: .env.schema)
      --check           change nothing; exit 1 if the example file is out of date

scan options
  [files...]            files to scan (default: every env file Git tracks here,
                        and example files in this folder)
      --strict          warnings count as problems too

  --format <name>       pretty (default), json, or github (annotations for GitHub Actions)
  --json                the same as --format json
  -h, --help            show this help
  -v, --version         show the version
      --no-color        plain output

Docs: https://github.com/Valintes/envguard
`;

const COMMANDS: Record<string, (argv: readonly string[], io: RunIo, color: boolean) => number> = {
  check: runCheck,
  init: runInit,
  sync: runSync,
  scan: runScan,
};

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

  const command = args[0] !== undefined && !args[0].startsWith('-') ? (args.shift() ?? 'check') : 'check';
  const color = io.color && !args.includes('--no-color');
  const flags = args.filter((arg) => arg !== '--no-color');

  try {
    const handler = COMMANDS[command];
    if (handler === undefined) throw new UsageError(`unknown command "${command}"`);
    return handler(flags, io, color);
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`envguard: ${error.message}\nRun "envguard --help" for usage.\n`);
      return EXIT.usage;
    }
    throw error;
  }
}
