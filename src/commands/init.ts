import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseDotenv, type ParsedEnvFile } from '../dotenv.js';
import { inferVariables, renderSchema } from '../init.js';
import { EXIT, type RunIo } from '../io.js';
import { parseOptions, UsageError } from '../options.js';
import { createStyle } from '../report.js';

export function runInit(argv: readonly string[], io: RunIo, color: boolean): number {
  const options = parseOptions(argv, {
    values: { '-f': 'from', '--from': 'from', '-s': 'schema', '--schema': 'schema' },
    switches: { '--force': 'force' },
  });
  const style = createStyle(color);

  const schemaPath = options.values['schema']?.at(-1) ?? '.env.schema';
  const schemaFile = resolve(io.cwd, schemaPath);
  if (existsSync(schemaFile) && !options.switches.has('force')) {
    throw new UsageError(`${schemaPath} already exists. Pass --force to overwrite it.`);
  }

  let fromPaths = options.values['from'];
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
    `${style.green('✔')} Wrote ${style.bold(schemaPath)} with ${variables.length} variables ` +
      style.dim(`(${secrets} secret, ${optional} optional)`) +
      `\n  Check the guessed types, then run ${style.bold('envguard check')}.\n`,
  );
  return EXIT.ok;
}
