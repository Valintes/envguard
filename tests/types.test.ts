import { describe, expect, it } from 'vitest';
import { checkValue, formatType, parseType, type TypeSpec } from '../src/types.js';

function type(text: string): TypeSpec {
  const parsed = parseType(text);
  if (typeof parsed === 'string') throw new Error(parsed);
  return parsed;
}

describe('parseType', () => {
  it('reads every type, with arguments', () => {
    expect(type('int(min=1,max=10)')).toEqual({ kind: 'int', min: 1, max: 10 });
    expect(type('string(min=8)')).toEqual({ kind: 'string', min: 8 });
    expect(type('enum(a, b,c)')).toEqual({ kind: 'enum', values: ['a', 'b', 'c'] });
    expect(type('url(https,postgres:)')).toEqual({ kind: 'url', protocols: ['https', 'postgres'] });
    expect(type('url')).toEqual({ kind: 'url', protocols: [] });
    for (const name of ['bool', 'port', 'email', 'json', 'number']) {
      expect(type(name).kind).toBe(name);
    }
  });

  it('explains what is wrong with a type', () => {
    expect(parseType('integer')).toContain('unknown type "integer"');
    expect(parseType('int(low=1)')).toContain('min=<number>');
    expect(parseType('int(min=5,max=1)')).toContain('min greater than max');
    expect(parseType('enum()')).toContain('at least one value');
    expect(parseType('bool(x)')).toContain('takes no arguments');
  });

  it('writes a type back as it was written', () => {
    for (const text of ['int(min=1,max=10)', 'string', 'url(https)', 'enum(a,b)', 'port']) {
      expect(formatType(type(text))).toBe(text);
    }
  });
});

describe('checkValue', () => {
  const cases: [string, string, boolean][] = [
    ['string(min=3)', 'ab', false],
    ['string(max=3)', 'abcd', false],
    ['string', '', true],
    ['int', '42', true],
    ['int', '-7', true],
    ['int', '4.2', false],
    ['int(min=1)', '0', false],
    ['int(max=10)', '11', false],
    ['number', '4.2', true],
    ['number', '1e3', true],
    ['number', 'abc', false],
    ['bool', 'TRUE', true],
    ['bool', 'off', true],
    ['bool', 'maybe', false],
    ['port', '8080', true],
    ['port', '0', false],
    ['port', '70000', false],
    ['url', 'https://example.com', true],
    ['url', 'example.com', false],
    ['url', 'localhost:5432/app', false],
    ['url', 'redis://cache:6379', true],
    ['url(postgres,postgresql)', 'postgres://u:p@db:5432/app', true],
    ['url(https)', 'http://example.com', false],
    ['email', 'a@b.co', true],
    ['email', 'not-an-email', false],
    ['enum(dev,prod)', 'prod', true],
    ['enum(dev,prod)', 'staging', false],
    ['json', '{"a":1}', true],
    ['json', '{a:1}', false],
  ];
  it.each(cases)('%s with %j → valid: %s', (typeText, value, valid) => {
    expect(checkValue(value, type(typeText)) === undefined).toBe(valid);
  });
});
