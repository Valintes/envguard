import { describe, expect, it } from 'vitest';
import { parseDotenv } from '../src/dotenv.js';
import { parseSchema } from '../src/schema.js';
import { exampleDrift, renderExample } from '../src/sync.js';

const SCHEMA = parseSchema(
  [
    'DATABASE_URL = url secret  # where the data lives',
    'PORT         = port default=3000',
    'NODE_ENV     = enum(development,production)',
    'GREETING     = string optional',
  ].join('\n'),
);

describe('renderExample', () => {
  it('lists every variable in schema order with its type, leaving secrets empty', () => {
    expect(renderExample(SCHEMA, '.env.schema')).toBe(
      [
        '# Generated from .env.schema by envguard sync: edit the schema, then run envguard sync.',
        '# Copy this file to .env and fill in the values.',
        '',
        '# where the data lives (url, required, secret)',
        'DATABASE_URL=',
        '',
        '# port, default 3000',
        'PORT=3000',
        '',
        '# enum(development,production), required',
        'NODE_ENV=',
        '',
        '# string, optional',
        'GREETING=',
        '',
      ].join('\n'),
    );
  });

  it('keeps valid example values, drops invalid ones, and never keeps a secret', () => {
    const existing = parseDotenv(
      'DATABASE_URL=postgres://u:p@db/app\nPORT=notaport\nNODE_ENV=development\nGREETING=hello there',
    );
    const text = renderExample(SCHEMA, '.env.schema', existing);
    expect(text).toContain('DATABASE_URL=\n');
    expect(text).toContain('PORT=3000\n');
    expect(text).toContain('NODE_ENV=development\n');
    expect(text).toContain('GREETING="hello there"\n');
    // What it writes reads back as the same values.
    expect(parseDotenv(text).values.get('GREETING')?.value).toBe('hello there');
  });
});

describe('exampleDrift', () => {
  it('names missing and extra variables, and is in date only when the text matches', () => {
    const existingText = 'PORT=3000\nOLD_THING=1\n';
    const existing = parseDotenv(existingText);
    const expected = renderExample(SCHEMA, '.env.schema', existing);
    expect(exampleDrift(expected, SCHEMA, existing, existingText)).toEqual({
      missing: ['DATABASE_URL', 'NODE_ENV', 'GREETING'],
      extra: ['OLD_THING'],
      outOfDate: true,
    });
    const synced = parseDotenv(expected);
    expect(exampleDrift(expected, SCHEMA, synced, expected.replace(/\n/g, '\r\n')).outOfDate).toBe(false);
  });
});
