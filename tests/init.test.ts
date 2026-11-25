import { describe, expect, it } from 'vitest';
import { parseDotenv } from '../src/dotenv.js';
import { inferType, inferVariables, renderSchema } from '../src/init.js';
import { parseSchema } from '../src/schema.js';

describe('inferType', () => {
  it('guesses types from names and values', () => {
    expect(inferType('PORT', '3000')).toEqual({ kind: 'port' });
    expect(inferType('DB_PORT', '5432')).toEqual({ kind: 'port' });
    expect(inferType('WORKERS', '4')).toEqual({ kind: 'int' });
    expect(inferType('RATIO', '0.5')).toEqual({ kind: 'number' });
    expect(inferType('DEBUG', 'false')).toEqual({ kind: 'bool' });
    expect(inferType('API', 'https://api.example.com')).toEqual({ kind: 'url', protocols: [] });
    expect(inferType('ADMIN', 'ops@example.com')).toEqual({ kind: 'email' });
    expect(inferType('FEATURES', '["a","b"]')).toEqual({ kind: 'json' });
    expect(inferType('NAME', 'hello')).toEqual({ kind: 'string' });
    expect(inferType('NODE_ENV', 'whatever').kind).toBe('enum');
  });
});

describe('inferVariables + renderSchema', () => {
  const example = parseDotenv(
    'DATABASE_URL=postgres://user:pass@localhost/app\nPORT=3000\nSTRIPE_SECRET_KEY=changeme\nOPTIONAL_THING=',
  );
  const env = parseDotenv('PORT=8080\nSTRIPE_SECRET_KEY=sk_live_realvalue\nLOCAL_ONLY=true');

  it('keeps the example order, adds keys only in .env, and marks secrets and optional ones', () => {
    const variables = inferVariables([example, env]);
    expect(variables.map((v) => v.name)).toEqual([
      'DATABASE_URL',
      'PORT',
      'STRIPE_SECRET_KEY',
      'OPTIONAL_THING',
      'LOCAL_ONLY',
    ]);
    expect(variables.find((v) => v.name === 'DATABASE_URL')).toMatchObject({ secret: true });
    expect(variables.find((v) => v.name === 'STRIPE_SECRET_KEY')).toMatchObject({ secret: true });
    expect(variables.find((v) => v.name === 'OPTIONAL_THING')).toMatchObject({ required: false });
    expect(variables.find((v) => v.name === 'LOCAL_ONLY')?.type).toEqual({ kind: 'bool' });
  });

  it('writes a schema that parses cleanly and contains no values', () => {
    const text = renderSchema(inferVariables([example, env]), ['.env.example', '.env']);
    expect(parseSchema(text).problems).toEqual([]);
    expect(text).not.toContain('sk_live_realvalue');
    expect(text).not.toContain('pass@');
    expect(text).not.toContain('8080');
    expect(text).toContain('OPTIONAL_THING    = string  optional');
  });
});
