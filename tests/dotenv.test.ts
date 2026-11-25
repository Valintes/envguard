import { describe, expect, it } from 'vitest';
import { parseDotenv } from '../src/dotenv.js';

const value = (source: string, key: string) => parseDotenv(source).values.get(key)?.value;

describe('parseDotenv', () => {
  it('reads plain assignments with their line numbers, skipping blanks and comments', () => {
    const parsed = parseDotenv('# a comment\n\nPORT=3000\nHOST = localhost \n');
    expect(parsed.problems).toEqual([]);
    expect(parsed.entries).toEqual([
      { key: 'PORT', value: '3000', line: 3 },
      { key: 'HOST', value: 'localhost', line: 4 },
    ]);
  });

  it('accepts an export prefix and Windows line endings', () => {
    const parsed = parseDotenv('export A=1\r\nB=2\r\n');
    expect([...parsed.values.keys()]).toEqual(['A', 'B']);
    expect(value('export A=1\r\n', 'A')).toBe('1');
  });

  it('drops an inline comment after an unquoted value, but keeps # inside a value', () => {
    expect(value('A=hello # greeting', 'A')).toBe('hello');
    expect(value('URL=https://x.dev/#top', 'URL')).toBe('https://x.dev/#top');
  });

  it('keeps single-quoted values literal', () => {
    expect(value("A='a # b \\n c'", 'A')).toBe('a # b \\n c');
  });

  it('unescapes double-quoted values and lets them span lines', () => {
    expect(value('A="line1\\nline2 \\"q\\""', 'A')).toBe('line1\nline2 "q"');
    const parsed = parseDotenv('KEY="-----BEGIN\nabc\n-----END"\nNEXT=1');
    expect(parsed.values.get('KEY')).toEqual({ key: 'KEY', value: '-----BEGIN\nabc\n-----END', line: 1 });
    expect(parsed.values.get('NEXT')?.line).toBe(4);
  });

  it('treats an empty value as an empty string', () => {
    expect(value('A=', 'A')).toBe('');
    expect(value('A=""', 'A')).toBe('');
  });

  it('lets the last assignment win while keeping every entry', () => {
    const parsed = parseDotenv('A=1\nA=2');
    expect(parsed.values.get('A')).toEqual({ key: 'A', value: '2', line: 2 });
    expect(parsed.entries).toHaveLength(2);
  });

  it('reports lines it cannot read, with their line numbers', () => {
    const parsed = parseDotenv('JUST_A_WORD\n1BAD=x\nA="open\nB=\'open');
    expect(parsed.problems.map((p) => p.line)).toEqual([1, 2, 3]);
    expect(parsed.problems[0]?.message).toContain('expected KEY=value');
    expect(parsed.problems[1]?.message).toContain('not a valid variable name');
    expect(parsed.problems[2]?.message).toContain('never closed');
  });

  it('reports text after a closing quote', () => {
    const parsed = parseDotenv('A="x" y');
    expect(parsed.problems[0]?.message).toContain('unexpected text');
  });
});
