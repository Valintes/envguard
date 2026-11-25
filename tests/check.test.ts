import { describe, expect, it } from 'vitest';
import { check, type EnvSource } from '../src/check.js';
import { parseDotenv } from '../src/dotenv.js';
import { parseSchema } from '../src/schema.js';

const SCHEMA = parseSchema(
  [
    'DATABASE_URL = url secret',
    'PORT         = port default=3000',
    'NODE_ENV     = enum(development,production)',
    'API_KEY      = string(min=8) secret',
    'DEBUG        = bool optional',
  ].join('\n'),
);

const file = (label: string, source: string): EnvSource => ({
  label,
  kind: 'file',
  parsed: parseDotenv(source),
});

describe('check', () => {
  it('passes a complete, valid file and notes the defaults it uses', () => {
    const result = check(SCHEMA, '.env.schema', [
      file('.env', 'DATABASE_URL=postgres://db/app\nNODE_ENV=production\nAPI_KEY=abcdefgh'),
    ]);
    expect(result.issues).toEqual([]);
    expect(result).toMatchObject({ errors: 0, warnings: 0, checked: 5, defaulted: ['PORT'] });
  });

  it('finds missing, empty, invalid, unknown and duplicate variables', () => {
    const result = check(SCHEMA, '.env.schema', [
      file('.env', 'NODE_ENV=staging\nNODE_ENV=staging\nAPI_KEY=\nPORT=abc\nEXTRA=1'),
    ]);
    const byCode = Object.fromEntries(result.issues.map((issue) => [issue.code, issue]));
    expect(byCode['missing']).toMatchObject({ variable: 'DATABASE_URL', severity: 'error' });
    expect(byCode['empty']).toMatchObject({
      variable: 'API_KEY',
      location: { file: '.env', line: 3 },
    });
    expect(byCode['invalid']).toBeDefined();
    expect(result.issues.filter((i) => i.code === 'invalid').map((i) => i.variable).sort()).toEqual([
      'NODE_ENV',
      'PORT',
    ]);
    expect(byCode['unknown']).toMatchObject({ variable: 'EXTRA', severity: 'warning' });
    expect(byCode['duplicate']).toMatchObject({
      variable: 'NODE_ENV',
      location: { file: '.env', line: 2 },
    });
    expect(result).toMatchObject({ errors: 4, warnings: 2 });
  });

  it('never reports the value of a secret variable', () => {
    const result = check(SCHEMA, '.env.schema', [
      file('.env', 'DATABASE_URL=not a url with a password\nNODE_ENV=staging\nAPI_KEY=short'),
    ]);
    const invalid = result.issues.filter((issue) => issue.code === 'invalid');
    expect(invalid.find((i) => i.variable === 'DATABASE_URL')?.value).toBeUndefined();
    expect(invalid.find((i) => i.variable === 'API_KEY')?.value).toBeUndefined();
    expect(invalid.find((i) => i.variable === 'NODE_ENV')?.value).toBe('staging');
    expect(JSON.stringify(result)).not.toContain('password');
    expect(JSON.stringify(result)).not.toContain('short');
  });

  it('lets a later source override an earlier one', () => {
    const result = check(SCHEMA, '.env.schema', [
      file('.env', 'DATABASE_URL=postgres://db/app\nNODE_ENV=staging\nAPI_KEY=abcdefgh'),
      file('.env.local', 'NODE_ENV=development'),
    ]);
    expect(result.errors).toBe(0);
  });

  it('makes unknown variables errors in strict mode', () => {
    const result = check(
      SCHEMA,
      '.env.schema',
      [file('.env', 'DATABASE_URL=postgres://db/app\nNODE_ENV=production\nAPI_KEY=abcdefgh\nX=1')],
      { strict: true },
    );
    expect(result.issues).toMatchObject([{ code: 'unknown', severity: 'error', variable: 'X' }]);
  });

  it('reports syntax problems in the schema and in env files as errors', () => {
    const result = check(parseSchema('A = nope'), 'my.schema', [file('.env', 'oops')]);
    expect(result.issues).toMatchObject([
      { code: 'schema-syntax', location: { file: 'my.schema', line: 1 } },
      { code: 'env-syntax', location: { file: '.env', line: 1 } },
    ]);
  });
});
