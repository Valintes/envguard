import { describe, expect, it } from 'vitest';
import { parseSchema } from '../src/schema.js';

describe('parseSchema', () => {
  it('reads variables, flags, defaults and descriptions', () => {
    const schema = parseSchema(
      [
        '# header comment',
        'DATABASE_URL = url(postgres,postgresql) secret   # where the data lives',
        'PORT         = port default=3000',
        'NODE_ENV     = enum(development, production, test)',
        'SENTRY_DSN   = url optional secret',
        'GREETING     = string default="hello world"',
        'FLAG         = bool required',
      ].join('\n'),
    );
    expect(schema.problems).toEqual([]);
    expect(schema.variables.get('DATABASE_URL')).toEqual({
      name: 'DATABASE_URL',
      type: { kind: 'url', protocols: ['postgres', 'postgresql'] },
      required: true,
      secret: true,
      description: 'where the data lives',
      line: 2,
    });
    expect(schema.variables.get('PORT')).toMatchObject({ required: false, default: '3000' });
    expect(schema.variables.get('NODE_ENV')?.type).toEqual({
      kind: 'enum',
      values: ['development', 'production', 'test'],
    });
    expect(schema.variables.get('SENTRY_DSN')).toMatchObject({ required: false, secret: true });
    expect(schema.variables.get('GREETING')?.default).toBe('hello world');
    expect(schema.variables.get('FLAG')?.required).toBe(true);
  });

  it('reports each broken line and keeps reading the rest', () => {
    const schema = parseSchema(
      [
        'NO_EQUALS url',
        'A = ',
        'B = integer',
        'C = int sometimes',
        'D = port default=99999',
        'E = string required optional',
        'F = string',
        'F = int',
        'G = bool',
      ].join('\n'),
    );
    expect(schema.problems.map((p) => p.line)).toEqual([1, 2, 3, 4, 5, 6, 8]);
    expect(schema.problems.map((p) => p.message)).toEqual([
      'expected NAME = type, found "NO_EQUALS url"',
      'A has no type',
      'B: unknown type "integer" (expected one of: string, int, number, bool, port, url, email, enum, json)',
      'C: unknown flag "sometimes" (expected required, optional, secret or default=…)',
      'D: its default "99999" must be a port number (1-65535)',
      'E cannot be both required and optional',
      'F is already declared on line 7',
    ]);
    expect([...schema.variables.keys()]).toEqual(['F', 'G']);
  });

  it('does not take a # inside quotes or parentheses for a comment', () => {
    const schema = parseSchema('A = enum(#1,#2)\nB = string default="#fff"  # colour');
    expect(schema.problems).toEqual([]);
    expect(schema.variables.get('A')?.type).toEqual({ kind: 'enum', values: ['#1', '#2'] });
    expect(schema.variables.get('B')).toMatchObject({ default: '#fff', description: 'colour' });
  });
});
